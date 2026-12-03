// The skill's own script: licence gate, scaffold, update, site, logo and hand-off.
// No npm install here; the slow end-to-end test is project.test.mjs.

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { FIXTURES, PLUGIN, SCRIPT, TEMPLATE, readJson, runScript, runScriptAsync, tempDir } from "./helpers.mjs";

const { setFrontmatter, analyseSite, imageKindOf, REMOTION_LICENSE } = await import(pathToFileURL(SCRIPT).href);
const VERSION = readJson(path.join(PLUGIN, ".claude-plugin", "plugin.json")).version;

const temps = [];
const fresh = (prefix) => {
  const dir = tempDir(prefix);
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000100" + "05fe02fea7e7b80000000049454e44ae426082",
  "hex",
);

// ---------------------------------------------------------------- scaffold

test("scaffold refuses without the licence consent and writes nothing", () => {
  const dir = path.join(fresh("nolicence"), "project");
  const result = runScript(["scaffold", dir]);
  assert.equal(result.status, 3);
  assert.match(result.stderr, /free for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation/);
  assert.match(result.stderr, /Company License/);
  assert.match(result.stderr, /--accept-remotion-license/);
  assert.equal(fs.existsSync(dir), false);
  assert.match(REMOTION_LICENSE, /remotion\.pro/);
});

test("scaffold copies the template, stamps the version and separates engine from user files", () => {
  const dir = path.join(fresh("scaffold"), "project");
  const result = runScript(["scaffold", dir, "--accept-remotion-license", "--no-install"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(dir, ".explainer-video-version"), "utf8").trim(), VERSION);
  for (const file of ["package.json", "tsconfig.json", ".gitignore", "src/Root.tsx", "src/scenes/custom/index.ts", "src/engine/index.ts", "src/engine/cli/video.mjs"]) {
    assert.ok(fs.existsSync(path.join(dir, ...file.split("/"))), file);
  }
  for (const folder of ["stories", "recordings", "public/brand"]) {
    assert.ok(fs.statSync(path.join(dir, ...folder.split("/"))).isDirectory(), folder);
  }
  assert.equal(fs.existsSync(path.join(dir, "_gitignore")), false);
  const manifest = readJson(path.join(dir, "src", "engine", "manifest.json"));
  assert.equal(manifest.version, VERSION);
  assert.ok(Object.keys(manifest.files).includes("scenes/ChecklistScene.tsx"));
  assert.ok(!Object.keys(manifest.files).some((f) => !fs.existsSync(path.join(dir, "src", "engine", ...f.split("/")))));
});

test("scaffold refuses a folder with files in it", () => {
  const dir = fresh("busy");
  fs.writeFileSync(path.join(dir, "notes.txt"), "mine");
  const result = runScript(["scaffold", dir, "--accept-remotion-license", "--no-install"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not empty/);
  assert.deepEqual(fs.readdirSync(dir), ["notes.txt"]);
});

// ---------------------------------------------------------------- update

test("update shows the plan, changes nothing without --yes, then replaces only src/engine", () => {
  const dir = path.join(fresh("update"), "project");
  assert.equal(runScript(["scaffold", dir, "--accept-remotion-license", "--no-install"]).status, 0);

  const userFiles = {
    "brand.json": '{"name": "mine"}\n',
    "src/Root.tsx": fs.readFileSync(path.join(dir, "src", "Root.tsx"), "utf8") + "// my own composition goes here\n",
    "src/scenes/custom/index.ts": fs.readFileSync(path.join(dir, "src", "scenes", "custom", "index.ts"), "utf8") + "// mine\n",
    "stories/my-video.json": '{"title": "mine"}\n',
  };
  for (const [file, content] of Object.entries(userFiles)) {
    fs.writeFileSync(path.join(dir, ...file.split("/")), content);
  }
  // Simulate an older engine: one file changed, one file that the new version removes,
  // one file missing that the new version adds, and an older pinned dependency.
  const changed = path.join(dir, "src", "engine", "scenes", "ChecklistScene.tsx");
  fs.writeFileSync(changed, fs.readFileSync(changed, "utf8").replace("gap={52}", "gap={40}"));
  fs.writeFileSync(path.join(dir, "src", "engine", "scenes", "OldScene.tsx"), "export const OldScene = 1;\n");
  fs.rmSync(path.join(dir, "src", "engine", "layout", "SafeZoneGuide.tsx"));
  const pkgFile = path.join(dir, "package.json");
  const pkg = readJson(pkgFile);
  pkg.dependencies.remotion = "4.0.400";
  pkg.dependencies["my-own-package"] = "1.2.3";
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2));

  const dry = runScript(["update", dir, "--json"]);
  assert.equal(dry.status, 0, dry.stderr);
  const plan = JSON.parse(dry.stdout);
  assert.equal(plan.applied, false);
  assert.deepEqual(plan.changed, ["scenes/ChecklistScene.tsx"]);
  assert.deepEqual(plan.removed, ["scenes/OldScene.tsx"]);
  assert.deepEqual(plan.added, ["layout/SafeZoneGuide.tsx"]);
  assert.deepEqual(plan.localEdits.sort(), ["scenes/ChecklistScene.tsx", "scenes/OldScene.tsx"]);
  assert.deepEqual(plan.dependencies, [{ section: "dependencies", name: "remotion", from: "4.0.400", to: "4.0.448" }]);
  assert.match(fs.readFileSync(changed, "utf8"), /gap=\{40\}/, "dry run changed nothing");

  const diff = runScript(["update", dir, "--diff"]);
  assert.match(diff.stdout, /-    <Content gap=\{40\}>/);
  assert.match(diff.stdout, /\+    <Content gap=\{52\}>/);

  const applied = runScript(["update", dir, "--yes", "--no-install"]);
  assert.equal(applied.status, 0, applied.stderr);
  for (const [file, content] of Object.entries(userFiles)) {
    assert.equal(fs.readFileSync(path.join(dir, ...file.split("/")), "utf8"), content, `${file} untouched`);
  }
  assert.equal(
    fs.readFileSync(changed, "utf8"),
    fs.readFileSync(path.join(TEMPLATE, "src", "engine", "scenes", "ChecklistScene.tsx"), "utf8"),
  );
  assert.equal(fs.existsSync(path.join(dir, "src", "engine", "scenes", "OldScene.tsx")), false);
  assert.ok(fs.existsSync(path.join(dir, "src", "engine", "layout", "SafeZoneGuide.tsx")));
  const after = readJson(pkgFile);
  assert.equal(after.dependencies.remotion, "4.0.448");
  assert.equal(after.dependencies["my-own-package"], "1.2.3", "a user dependency stays");

  const again = JSON.parse(runScript(["update", dir, "--json"]).stdout);
  assert.equal(again.upToDate, true);
  assert.deepEqual(again.localEdits, []);
});

test("update refuses a folder that is not a project", () => {
  const result = runScript(["update", fresh("notproject")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not an explainer-video project/);
});

// ---------------------------------------------------------------- logo

test("logo accepts SVG and PNG by their bytes and refuses JPEG", () => {
  const project = fresh("logo");
  const svg = path.join(FIXTURES, "brands", "dark", "logo.svg");
  const ok = runScript(["logo", "--project", project, "--file", svg]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).logo, "brand/logo.svg");
  assert.ok(fs.existsSync(path.join(project, "public", "brand", "logo.svg")));

  const pngFile = path.join(project, "mark.png");
  fs.writeFileSync(pngFile, PNG);
  const png = runScript(["logo", "--project", project, "--file", pngFile, "--name", "logo-light"]);
  assert.equal(JSON.parse(png.stdout).logo, "brand/logo-light.png");

  const jpeg = path.join(project, "photo.svg");
  fs.writeFileSync(jpeg, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]));
  const refused = runScript(["logo", "--project", project, "--file", jpeg]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /must be an SVG or PNG/);
  assert.match(refused.stderr, /JPEG/);
  assert.equal(imageKindOf(Buffer.from([0, 0, 1, 0, 1, 0])), "ico");
});

// ---------------------------------------------------------------- site and logo download

let server;
let base;
before(async () => {
  const html = `<!doctype html><html><head>
    <meta name="theme-color" content="#0F766E">
    <link rel="stylesheet" href="/style.css">
    <link rel="icon" href="/favicon.ico">
    <link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;700&display=swap" rel="stylesheet">
    <meta property="og:image" content="/social.png">
    <style>:root { --brand-primary: #0f766e; --text-color: rgb(31, 41, 51); }</style>
  </head><body style="background:#F7F4EE">
    <img src="/assets/logo.svg" alt="Example logo"><h1 style="color:#1F2933">Hi</h1>
  </body></html>`;
  const css = `body { font-family: "Fraunces", Georgia, serif; color: #1F2933; background: #f7f4ee; }
    .button { background: #0F766E; color: #fff; } a { color: #0F766E; }`;
  server = http.createServer((req, res) => {
    if (req.url === "/") return res.writeHead(200, { "content-type": "text/html" }).end(html);
    if (req.url === "/style.css") return res.writeHead(200, { "content-type": "text/css" }).end(css);
    if (req.url === "/assets/logo.svg") {
      return res.writeHead(200, { "content-type": "image/svg+xml" }).end(fs.readFileSync(path.join(FIXTURES, "brands", "light", "logo.svg")));
    }
    if (req.url === "/favicon.ico") return res.writeHead(200).end(Buffer.from([0, 0, 1, 0, 1, 0]));
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test("site reports theme colour, brand colours, fonts and logo candidates", async () => {
  const result = await runScriptAsync(["site", `${base}/`]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.themeColors, ["#0F766E"]);
  assert.equal(report.stylesheetsRead, 1);
  assert.equal(report.colors[0].hex, "#0F766E");
  assert.ok(report.colors.some((c) => c.hex === "#F7F4EE"));
  assert.ok(report.cssVariables.some((v) => v.name === "--brand-primary" && v.hex === "#0F766E"));
  assert.ok(report.cssVariables.some((v) => v.name === "--text-color" && v.hex === "#1F2933"));
  assert.equal(report.fonts[0].family, "Fraunces");
  assert.deepEqual(report.googleFonts, ["Fraunces"]);
  const urls = report.logoCandidates.map((c) => c.url);
  assert.ok(urls.includes(`${base}/assets/logo.svg`));
  assert.ok(urls.includes(`${base}/favicon.ico`));
});

test("logo --url downloads an SVG and refuses an ICO", async () => {
  const project = fresh("logourl");
  const ok = await runScriptAsync(["logo", "--project", project, "--url", `${base}/assets/logo.svg`]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).kind, "svg");
  const ico = await runScriptAsync(["logo", "--project", project, "--url", `${base}/favicon.ico`]);
  assert.equal(ico.status, 1);
  assert.match(ico.stderr, /ICO/);
});

test("analyseSite works on a page without stylesheets", () => {
  const report = analyseSite('<meta name="theme-color" content="#123">', "", "https://example.com/");
  assert.deepEqual(report.themeColors, ["#112233"]);
});

// ---------------------------------------------------------------- handoff

const POST = `---
date: 2026-10-22
status: queued
format: text
aanleiding: |
  Two lines
  of notes.
---

Ik zag gisteren mijn tijdlijn vollopen. (Met haakjes.)

---

## Notes

Private.
`;

test("handoff copies the video next to the post and sets format and title, leaving the text as it was", () => {
  const dir = fresh("handoff");
  const post = path.join(dir, "2026-10-22-my-post.md");
  fs.writeFileSync(post, POST);
  const video = path.join(dir, "render.mp4");
  fs.writeFileSync(video, Buffer.alloc(80_000, 1));
  const result = runScript(["handoff", "--video", video, "--post", post, "--title", 'The "PHP" leak explained']);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(path.join(dir, "2026-10-22-my-post.mp4")));
  const text = fs.readFileSync(post, "utf8");
  assert.match(text, /^format: video$/m);
  assert.match(text, /^video_title: "The \\"PHP\\" leak explained"$/m);
  assert.doesNotMatch(text, /^format: text$/m);
  assert.match(text, /aanleiding: \|\n {2}Two lines\n {2}of notes\./, "other frontmatter kept");
  const body = (s) => s.slice(s.indexOf("\n---\n", 4) + 5);
  assert.equal(body(text), body(POST), "post text byte for byte the same");

  const again = runScript(["handoff", "--video", video, "--post", post]);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /--replace/);
  assert.equal(runScript(["handoff", "--video", video, "--post", post, "--replace"]).status, 0);
});

test("handoff refuses a video LinkedIn would refuse", () => {
  const dir = fresh("handoff-small");
  const post = path.join(dir, "post.md");
  fs.writeFileSync(post, POST);
  const video = path.join(dir, "tiny.mp4");
  fs.writeFileSync(video, Buffer.alloc(1000));
  const result = runScript(["handoff", "--video", video, "--post", post]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /75 KB to 500 MB/);
});

test("setFrontmatter adds frontmatter to a post that has none and keeps CRLF line endings", () => {
  assert.equal(setFrontmatter("Text\n", [["format", "video"]]), "---\nformat: video\n---\nText\n");
  const crlf = "---\r\ndate: 1\r\n---\r\nText\r\n";
  assert.equal(setFrontmatter(crlf, [["format", "video"]]), "---\r\ndate: 1\r\nformat: video\r\n---\r\nText\r\n");
});

test("doctor reports Node and npm", () => {
  const result = runScript(["doctor"]);
  const report = JSON.parse(result.stdout);
  assert.equal(report.node.ok, true);
  assert.ok(report.npm.version);
});
