// The packaging: manifest, marketplace, changelog, skill, README and template pins. A plugin
// that does not load fails silently; these tests make that loud.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PLUGIN, REPO, SKILL, TEMPLATE, filesIn, readJson } from "./helpers.mjs";

const manifest = readJson(path.join(PLUGIN, ".claude-plugin", "plugin.json"));

test("version is the same in plugin.json, the marketplace and the changelog", () => {
  const market = readJson(path.join(REPO, ".claude-plugin", "marketplace.json"));
  const entry = market.plugins.find((p) => p.name === manifest.name);
  assert.ok(entry, "listed in the marketplace");
  assert.equal(entry.version, manifest.version);
  assert.equal(path.resolve(REPO, entry.source), PLUGIN);
  assert.equal(entry.description, manifest.description);
  assert.match(fs.readFileSync(path.join(PLUGIN, "CHANGELOG.md"), "utf8"), new RegExp(`^## ${manifest.version.replace(/\./g, "\\.")} `, "m"));
});

test("the skill has a name and a description that says when to use it", () => {
  const text = fs.readFileSync(path.join(SKILL, "SKILL.md"), "utf8");
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(front, "SKILL.md starts with frontmatter");
  assert.match(front[1], /^name: explainer-video$/m);
  assert.match(front[1], /^description: .{80,}/m);
});

test("the video-clips skill has its frontmatter, the licence line and the rule that a clip says what was said", () => {
  const text = fs.readFileSync(path.join(PLUGIN, "skills", "video-clips", "SKILL.md"), "utf8");
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(front, "SKILL.md starts with frontmatter");
  assert.match(front[1], /^name: video-clips$/m);
  assert.match(front[1], /^description: .{80,}/m);
  for (const phrase of ["Company License", "up to 3 employees", "never rewrite", "highlight", "underline", "clips.mjs", "macOS only", "never publish"]) {
    assert.ok(text.includes(phrase), `video-clips SKILL.md mentions ${phrase}`);
  }
  for (const example of ["brand.example.json", "brand.local-font.example.json", "clip.example.json"]) {
    JSON.parse(fs.readFileSync(path.join(TEMPLATE, "src", "engine", "examples", example), "utf8"));
  }
});

test("the skill asks for logo, colours and website, gates the licence and documents both caption defaults", () => {
  const text = fs.readFileSync(path.join(SKILL, "SKILL.md"), "utf8");
  for (const phrase of ["logo", "colours", "website", "--accept-remotion-license", "Company License", "stills", "3 words", "5 words", "not yet run end-to-end on real recordings"]) {
    assert.ok(text.includes(phrase), `SKILL.md mentions ${phrase}`);
  }
});

test("the README opens with the licence notice and the install steps", () => {
  const text = fs.readFileSync(path.join(PLUGIN, "README.md"), "utf8");
  const top = text.split("\n").slice(0, 40).join("\n");
  assert.match(top, /Remotion/);
  assert.match(top, /Company License/);
  assert.match(top, /\/plugin marketplace add Vinix24\/claude-code-toolkit/);
  assert.match(top, /\/plugin install explainer-video@claude-code-toolkit/);
  for (const phrase of ["Tested on macOS", "3 words", "5 words", "not yet run end-to-end on real recordings", "What it does not do"]) {
    assert.ok(text.includes(phrase), `README mentions ${phrase}`);
  }
});

test("Remotion and every @remotion package are pinned to 4.0.448, every other dependency exactly", () => {
  const pkg = readJson(path.join(TEMPLATE, "package.json"));
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const [name, version] of Object.entries(all)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${name} is pinned exactly`);
    if (name === "remotion" || name.startsWith("@remotion/")) {
      assert.equal(version, "4.0.448", name);
    }
  }
  assert.equal(pkg.overrides.yauzl, "3.4.0");
  assert.equal(pkg.engines.node, ">=18");
});

test("no Remotion code, node_modules or render output is shipped in the template", () => {
  const files = filesIn(TEMPLATE).map((f) => path.relative(TEMPLATE, f).split(path.sep).join("/"));
  assert.ok(files.length > 30);
  assert.ok(!files.some((f) => f.startsWith("node_modules/") || f.startsWith("out/") || f.endsWith(".mp4") || f === "package-lock.json"));
});

test("no personal brand, private path or client material in the public plugin", () => {
  for (const file of filesIn(PLUGIN)) {
    if (/\.(png|mp4)$/.test(file) || file.endsWith("package.test.mjs")) continue;
    const text = fs.readFileSync(file, "utf8");
    assert.ok(!/vincent/i.test(text), `${path.relative(PLUGIN, file)} mentions a personal name`);
    assert.ok(!/kabeltjes|van deth|vnx|~\/Business|0a2463|f97316/i.test(text), `${path.relative(PLUGIN, file)} holds private material`);
  }
});

test("no TODO markers", () => {
  for (const file of filesIn(PLUGIN)) {
    if (/\.(png|mp4|svg)$/.test(file) || file.endsWith("package.test.mjs")) continue;
    assert.ok(!/\bTODO\b|\bFIXME\b/.test(fs.readFileSync(file, "utf8")), path.relative(PLUGIN, file));
  }
});

test("scripts the skill runs are Node or Python, never shell", () => {
  const scripts = filesIn(SKILL).filter((f) => /\.(sh|bash|zsh|ps1|bat|cmd)$/.test(f));
  assert.deepEqual(scripts, []);
});
