// End to end: scaffold a fresh project with npm install, typecheck it, validate brands and
// storyboards, render stills of every scene type in both formats with two brands, and one
// full video. Needs the network on the first run (npm, Chrome Headless Shell, Google Fonts).
//
// EXPLAINER_VIDEO_SKIP_SLOW=1 skips this file. EXPLAINER_VIDEO_KEEP=<dir> copies the stills
// and the video there for a look.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  FIXTURES,
  brandFile,
  installFixtureBrands,
  pngSize,
  readJson,
  runNode,
  runScript,
  storyFile,
  tempDir,
  writeJson,
} from "./helpers.mjs";

const skip = process.env.EXPLAINER_VIDEO_SKIP_SLOW === "1";
const keep = process.env.EXPLAINER_VIDEO_KEEP ? path.resolve(process.env.EXPLAINER_VIDEO_KEEP) : null;

let root;
let project;
let engine;

const video = (args) => runNode(project, [path.join("src", "engine", "cli", "video.mjs"), ...args]);
const tsc = () => runNode(project, [path.join("node_modules", "typescript", "bin", "tsc"), "--noEmit", "-p", "."]);
const importEngine = (...parts) => import(pathToFileURL(path.join(project, "src", "engine", ...parts)).href);
const keepCopy = (from, name) => {
  if (!keep) return;
  const to = path.join(keep, name);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
};

before(
  () => {
    if (skip) return;
    root = tempDir("project");
    project = path.join(root, "project");
    const result = runScript(["scaffold", project, "--accept-remotion-license"], { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    assert.equal(result.status, 0, `scaffold failed:\n${result.stdout}\n${result.stderr}`);
  },
  { timeout: 15 * 60 * 1000 },
);

after(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

test("the fresh scaffold has Remotion installed at 4.0.448 and typechecks clean", { skip }, () => {
  for (const pkg of ["remotion", "@remotion/cli", "@remotion/renderer", "@remotion/bundler", "@remotion/google-fonts", "@remotion/captions"]) {
    assert.equal(readJson(path.join(project, "node_modules", ...pkg.split("/"), "package.json")).version, "4.0.448", pkg);
  }
  const result = tsc();
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("with test brands and a custom scene installed it still typechecks clean", { skip }, async () => {
  installFixtureBrands(project);
  for (const file of fs.readdirSync(path.join(FIXTURES, "custom"))) {
    fs.copyFileSync(path.join(FIXTURES, "custom", file), path.join(project, "src", "scenes", "custom", file));
  }
  const result = tsc();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  engine = {
    validate: await importEngine("model", "validate.mjs"),
    formats: await importEngine("model", "formats.mjs"),
    captions: await importEngine("model", "captions.mjs"),
  };
});

// ---------------------------------------------------------------- schemas

const refusedWith = (fn, fragment) => {
  try {
    fn();
  } catch (err) {
    assert.equal(err.name, "RefusedError");
    const text = [err.summary, ...err.problems].join("\n");
    assert.ok(text.includes(fragment), `expected "${fragment}" in:\n${text}`);
    return;
  }
  assert.fail(`expected a refusal containing "${fragment}"`);
};

test("brand.json: both test brands pass and every kind of mistake is refused", { skip }, () => {
  const { parseBrand } = engine.validate;
  const dark = readJson(brandFile("dark"));
  const light = readJson(brandFile("light"));
  assert.equal(parseBrand(dark).colors.background, "#14213D");
  assert.equal(parseBrand(light).font.family, "Fraunces");
  assert.equal(parseBrand({ ...light, colors: { background: "#fff", accent: "#0f766e" } }).colors.background, "#FFFFFF");

  const without = (key) => Object.fromEntries(Object.entries(dark).filter(([k]) => k !== key));
  refusedWith(() => parseBrand(undefined), "brand.json is missing");
  refusedWith(() => parseBrand(without("logo")), "brand.json has no logo");
  refusedWith(() => parseBrand(without("colors")), "brand.json has no colours");
  refusedWith(() => parseBrand(without("name")), "needs a name");
  refusedWith(() => parseBrand(without("font")), "brand.json has no font");
  refusedWith(() => parseBrand({ ...dark, colors: { background: "#14213D" } }), "no accent colour");
  refusedWith(() => parseBrand({ ...dark, colors: { ...dark.colors, accent: "orange" } }), 'accent colour must be a hex colour');
  refusedWith(() => parseBrand({ ...dark, colors: { ...dark.colors, text: "#12345" } }), "text colour must be a hex colour");
  refusedWith(() => parseBrand({ ...dark, colors: { ...dark.colors, primary: "#123456" } }), "primary");
  refusedWith(() => parseBrand({ ...dark, logo: "/Users/me/logo.svg" }), "not an absolute path");
  refusedWith(() => parseBrand({ ...dark, logo: "brand\\logo.svg" }), "forward slashes");
  refusedWith(() => parseBrand({ ...dark, logo: "../logo.svg" }), "must stay inside public/");
  refusedWith(() => parseBrand({ ...dark, logo: "brand/logo.jpg" }), "must be an SVG or PNG file");
  refusedWith(() => parseBrand({ ...dark, font: { source: "adobe", family: "X" } }), 'font.source must be "google"');
  refusedWith(() => parseBrand({ ...dark, font: { source: "google", family: "" } }), "needs a family name");
  refusedWith(() => parseBrand({ ...dark, font: { source: "local", family: "X", files: [] } }), "at least one file");
  refusedWith(() => parseBrand({ ...dark, captions: { faceShadow: "0 0 4px red; content: x" } }), "CSS text shadow");
  refusedWith(() => parseBrand({ ...dark, variants: { light: { text: "#000000" } } }), "light variant background");
  refusedWith(() => parseBrand({ ...dark, colour: {} }), "colour");
});

test("storyboards: the fixtures pass and every kind of mistake is refused", { skip }, () => {
  const { parseStoryboard, assertVariants, parseBrand } = engine.validate;
  const a = readJson(storyFile("scenes-a"));
  const b = readJson(storyFile("scenes-b"));
  assert.equal(parseStoryboard(a).scenes.length, 5);
  assert.equal(parseStoryboard(b).fps, 30);
  assert.equal(parseStoryboard({ ...b, fps: 60 }).fps, 60);

  const scenes = (list) => ({ ...a, scenes: list });
  const title = a.scenes[0];
  refusedWith(() => parseStoryboard(scenes(a.scenes.slice(0, 3))), "four to six scenes");
  refusedWith(() => parseStoryboard(scenes([...a.scenes, title, title])), "four to six scenes");
  refusedWith(() => parseStoryboard(scenes(a.scenes.slice(0, 4))), "an explainer runs 30 to 60 seconds");
  refusedWith(() => parseStoryboard(scenes(a.scenes.map((s) => ({ ...s, duration: 12.5 })))), "an explainer runs 30 to 60 seconds");
  refusedWith(() => parseStoryboard(scenes([{ ...title, duration: 1 }, ...a.scenes.slice(1)])), "at least 2.5 seconds");
  refusedWith(() => parseStoryboard(scenes([{ ...title, type: "quote" }, ...a.scenes.slice(1)])), "scene type must be one of");
  refusedWith(() => parseStoryboard(scenes([{ ...title, title: "x".repeat(71) }, ...a.scenes.slice(1)])), "longer than 70 characters");
  refusedWith(() => parseStoryboard(scenes([title, { ...a.scenes[3], items: ["only one"] }, ...a.scenes.slice(2)])), "two to five items");
  refusedWith(() => parseStoryboard(scenes([title, { ...a.scenes[2], bars: [{ label: "x", value: 1 }] }, ...a.scenes.slice(2)])), "two to four bars");
  refusedWith(() => parseStoryboard(scenes([title, { ...a.scenes[2], highlight: 5 }, ...a.scenes.slice(2)])), "highlight is the index of a bar");
  refusedWith(() => parseStoryboard(scenes([...a.scenes.slice(0, 4), { ...a.scenes[4], url: "not a url" }])), "url must be a web address");
  refusedWith(() => parseStoryboard({ ...a, fps: 25 }), "fps is 30 or 60");
  refusedWith(() => parseStoryboard(scenes([{ type: "custom", duration: 5, component: "lowercase" }, ...a.scenes.slice(1)])), "name of a custom scene");
  refusedWith(() => parseStoryboard({ ...a, sceens: [] }), "sceens");

  const lightScene = { ...b, scenes: b.scenes.map((s, i) => (i === 1 ? { ...s, variant: "light" } : s)) };
  assert.doesNotThrow(() => assertVariants(parseBrand(readJson(brandFile("dark"))), parseStoryboard(lightScene)));
  refusedWith(() => assertVariants(parseBrand(readJson(brandFile("light"))), parseStoryboard(lightScene)), "needs variants.light");
});

test("caption pages default to 3 words in 9:16 and 5 words in 4:5", { skip }, () => {
  const { defaultMaxWordsPerPage, SAFE_ZONES } = engine.formats;
  const { paginateCaptions } = engine.captions;
  assert.equal(defaultMaxWordsPerPage("9x16"), 3);
  assert.equal(defaultMaxWordsPerPage("4x5"), 5);
  assert.equal(SAFE_ZONES["9x16"].centerX, 502);
  const words = "one two three four five six seven eight nine ten eleven twelve".split(" ");
  const captions = words.map((w, i) => ({ text: i === 0 ? w : ` ${w}`, startMs: i * 300, endMs: i * 300 + 250, timestampMs: i * 300, confidence: null }));
  for (const [format, max] of [["9x16", 3], ["4x5", 5]]) {
    const pages = paginateCaptions(captions, { maxWordsPerPage: defaultMaxWordsPerPage(format) });
    assert.ok(pages.every((p) => p.tokens.length <= max), format);
    assert.equal(pages.find((p) => p.tokens.length === max)?.tokens.length, max, `${format} fills pages up to ${max}`);
    assert.equal(pages.flatMap((p) => p.tokens).length, words.length, "no word lost");
    assert.equal(pages[0].tokens[0].text, "one", "the first token has no leading space");
  }
  const split = paginateCaptions(
    [
      { text: "Stop.", startMs: 0, endMs: 200, timestampMs: 0, confidence: null },
      { text: " Next", startMs: 250, endMs: 400, timestampMs: 250, confidence: null },
    ],
    { maxWordsPerPage: 5 },
  );
  assert.equal(split.length, 2, "a page ends after a full stop");
  const four = "Three things to check".split(" ").map((w, i) => ({ text: i === 0 ? w : ` ${w}`, startMs: i * 200, endMs: i * 200 + 150, timestampMs: null, confidence: null }));
  assert.deepEqual(
    paginateCaptions(four, { maxWordsPerPage: 3 }).map((p) => p.text),
    ["Three things", "to check"],
    "four words with a maximum of three are split two and two",
  );
});

// ---------------------------------------------------------------- refusals through the CLI

test("check refuses a brand without logo, a missing logo file, an unknown font and a missing brand.json", { skip }, () => {
  const dir = path.join(root, "bad-brands");
  const dark = readJson(brandFile("dark"));
  const cases = [
    [{ ...dark, logo: undefined }, "brand.json has no logo"],
    [{ ...dark, logo: "brands/dark/missing.svg" }, "public/brands/dark/missing.svg does not exist"],
    [{ ...dark, logo: "brands/light/logo.svg".replace(".svg", ".png") }, "does not exist"],
    [{ ...dark, font: { source: "google", family: "Interr" } }, 'is not a Google Font'],
  ];
  cases.forEach(([brand, fragment], i) => {
    const file = path.join(dir, `brand-${i}.json`);
    writeJson(file, brand);
    const result = video(["check", "--brand", file]);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /^Refused/m);
    assert.ok(result.stderr.includes(fragment), `expected "${fragment}" in:\n${result.stderr}`);
  });
  const missing = video(["check", "--brand", path.join(dir, "nope.json")]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /nope\.json is missing/);
});

// ---------------------------------------------------------------- stills

const SIZES = { "4x5": [1080, 1350], "9x16": [1080, 1920] };

for (const brand of ["dark", "light"]) {
  for (const story of ["scenes-a", "scenes-b"]) {
    test(`stills: ${story} with the ${brand} brand, one per scene, in 4:5 and 9:16`, { skip, timeout: 10 * 60 * 1000 }, () => {
      const out = path.join(root, "stills", `${brand}-${story}`);
      const result = video(["stills", storyFile(story), "--brand", brandFile(brand), "--format", "both", "--out", out]);
      assert.equal(result.status, 0, result.stderr);
      const types = readJson(storyFile(story)).scenes.map((s) => s.type);
      for (const format of ["4x5", "9x16"]) {
        const files = fs.readdirSync(path.join(out, format)).sort();
        assert.deepEqual(files, types.map((t, i) => `${String(i + 1).padStart(2, "0")}-${t}.png`));
        for (const file of files) {
          const size = pngSize(path.join(out, format, file));
          assert.deepEqual([size.width, size.height], SIZES[format], `${format}/${file}`);
          assert.ok(fs.statSync(path.join(out, format, file)).size > 20_000, `${format}/${file} is not empty`);
        }
      }
      keepCopy(out, `stills/${brand}-${story}`);
    });
  }
}

test("every scene type was rendered in both formats with both brands", { skip }, () => {
  const seen = new Set();
  for (const brand of ["dark", "light"]) {
    for (const story of ["scenes-a", "scenes-b"]) {
      for (const format of ["4x5", "9x16"]) {
        for (const file of fs.readdirSync(path.join(root, "stills", `${brand}-${story}`, format))) {
          seen.add(`${brand} ${format} ${file.slice(3, -4)}`);
        }
      }
    }
  }
  for (const brand of ["dark", "light"]) {
    for (const format of ["4x5", "9x16"]) {
      for (const type of ["title", "number", "bars", "checklist", "before-after", "statement", "closing"]) {
        assert.ok(seen.has(`${brand} ${format} ${type}`), `${brand} ${format} ${type}`);
      }
    }
  }
});

test("a scene on the light variant and a custom scene render; an unknown custom scene is refused", { skip, timeout: 5 * 60 * 1000 }, () => {
  const b = readJson(storyFile("scenes-b"));
  const story = path.join(project, "stories", "variant-and-custom.json");
  writeJson(story, {
    ...b,
    scenes: [
      b.scenes[0],
      { ...b.scenes[1], variant: "light" },
      { type: "custom", duration: 7, component: "RingScene", props: { percent: 72, label: "of the sessions rotated in time" } },
      b.scenes[3],
    ],
  });
  const out = path.join(root, "stills", "variant-and-custom");
  const result = video(["stills", story, "--brand", brandFile("dark"), "--format", "9x16", "--out", out, "--guides"]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(path.join(out, "02-before-after.png")));
  assert.ok(fs.existsSync(path.join(out, "03-custom.png")));
  keepCopy(out, "stills/variant-and-custom-9x16-with-guides");

  const badProps = path.join(project, "stories", "bad-custom-props.json");
  writeJson(badProps, { ...readJson(story), scenes: readJson(story).scenes.map((s) => (s.type === "custom" ? { ...s, props: { percent: 140, label: "x" } } : s)) });
  const refusedProps = video(["stills", badProps, "--brand", brandFile("dark"), "--format", "4x5", "--out", path.join(root, "never")]);
  assert.equal(refusedProps.status, 1);
  assert.match(refusedProps.stderr, /custom scene RingScene are invalid/);

  const unknown = path.join(project, "stories", "unknown-custom.json");
  writeJson(unknown, { ...readJson(story), scenes: readJson(story).scenes.map((s) => (s.type === "custom" ? { ...s, component: "MissingScene" } : s)) });
  const refused = video(["check", unknown, "--brand", brandFile("dark")]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /MissingScene\.tsx does not exist/);

  const lightOnly = video(["check", story, "--brand", brandFile("light")]);
  assert.equal(lightOnly.status, 1);
  assert.match(lightOnly.stderr, /needs variants\.light/);
});

test("a local font file in public/ is loaded, and a missing one is refused", { skip, timeout: 5 * 60 * 1000 }, () => {
  const fetcher = path.join(project, "out", "fetch-font.mjs");
  const target = path.join(project, "public", "fonts", "test-local.woff2");
  fs.mkdirSync(path.dirname(fetcher), { recursive: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(
    fetcher,
    `import fs from "node:fs";
import { getInfo } from "@remotion/google-fonts/Inter";
const response = await fetch(getInfo().fonts.normal["700"].latin);
fs.writeFileSync(${JSON.stringify(target)}, Buffer.from(await response.arrayBuffer()));`,
  );
  const fetched = runNode(project, [fetcher]);
  assert.equal(fetched.status, 0, fetched.stderr);
  assert.ok(fs.statSync(target).size > 10_000, "a font file was fetched for the test");

  const local = {
    ...readJson(brandFile("dark")),
    font: { source: "local", family: "Test Local", files: [{ path: "fonts/test-local.woff2", weight: "100 900" }] },
  };
  const brand = path.join(root, "brand-local-font.json");
  writeJson(brand, local);
  const out = path.join(root, "stills", "local-font");
  const result = video(["stills", storyFile("scenes-a"), "--brand", brand, "--format", "4x5", "--out", out]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readdirSync(out).length, 5);
  keepCopy(out, "stills/local-font");

  writeJson(brand, { ...local, font: { ...local.font, files: [{ path: "fonts/missing.woff2" }] } });
  const refused = video(["check", "--brand", brand]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /public\/fonts\/missing\.woff2 does not exist/);
});

test("the example composition renders a scene on its own with captions", { skip, timeout: 5 * 60 * 1000 }, () => {
  const runner = path.join(root, "render-example.mjs");
  const lib = pathToFileURL(path.join(project, "src", "engine", "cli", "lib", "project.mjs")).href;
  const output = path.join(root, "stills", "example-scene-over-video.png");
  const brand = readJson(brandFile("dark"));
  const words = "Three things to check today".split(" ");
  const props = {
    brand,
    checklist: { title: "Ask your web host", items: ["Is it updated?", "Was it restarted?", "Is the version still supported?"] },
    number: { value: 7, suffix: "/10", label: "websites run on it" },
    closing: { text: "The full checklist is online.", url: "example.com/checklist" },
    captions: words.map((w, i) => ({ text: i === 0 ? w : ` ${w}`, startMs: 5000 + i * 350, endMs: 5000 + i * 350 + 300, timestampMs: null, confidence: null })),
  };
  fs.writeFileSync(
    runner,
    `import { bundleProject, openRenderBrowser, selectWithProps, renderFrame } from ${JSON.stringify(lib)};
const inputProps = ${JSON.stringify(props)};
const serveUrl = await bundleProject({ quiet: true });
const browser = await openRenderBrowser();
const composition = await selectWithProps({ serveUrl, id: "example-scene-over-video", inputProps, browser });
await renderFrame({ serveUrl, composition, inputProps, browser, frame: 190, output: ${JSON.stringify(output)} });
await browser.close({ silent: true });
console.log(JSON.stringify({ width: composition.width, height: composition.height, durationInFrames: composition.durationInFrames }));
`,
  );
  const result = runNode(project, [runner]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout.trim().split("\n").pop()), { width: 1080, height: 1920, durationInFrames: 450 });
  assert.deepEqual(Object.values(pngSize(output)), [1080, 1920]);
  keepCopy(output, "stills/example-scene-over-video.png");
});

// ---------------------------------------------------------------- video

test("a full video renders in 4:5 as H.264 at 30 fps", { skip, timeout: 15 * 60 * 1000 }, () => {
  const output = path.join(root, "scenes-a-dark-4x5.mp4");
  const result = video(["render", storyFile("scenes-a"), "--brand", brandFile("dark"), "--format", "4x5", "--out", output]);
  assert.equal(result.status, 0, result.stderr);
  const probe = path.join(project, "out", "probe.mjs");
  fs.mkdirSync(path.dirname(probe), { recursive: true });
  fs.writeFileSync(
    probe,
    `import { getVideoMetadata } from "@remotion/renderer";
console.log(JSON.stringify(await getVideoMetadata(${JSON.stringify(output)}, { logLevel: "error" })));`,
  );
  const probed = runNode(project, [probe]);
  assert.equal(probed.status, 0, probed.stderr);
  const meta = JSON.parse(probed.stdout);
  assert.equal(meta.width, 1080);
  assert.equal(meta.height, 1350);
  assert.equal(Math.round(meta.fps), 30);
  assert.equal(meta.codec, "h264");
  assert.ok(Math.abs(meta.durationInSeconds - 31) < 0.1, `duration ${meta.durationInSeconds}`);
  keepCopy(output, "scenes-a-dark-4x5.mp4");
});
