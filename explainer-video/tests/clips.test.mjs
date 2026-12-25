// Clips end to end: scaffold a project, check the clip and brand schemas, make a short video
// with ffmpeg (two pictures with a hard change between them, and a tone), cut a clip from it
// with a hand-written transcript, and render stills and a video with two brands that differ
// in font, colours and the way the active word is marked.
//
// Needs the network on the first run (npm, Chrome Headless Shell) and ffmpeg on PATH.
// Transcription and face detection are not run here: they need a Whisper package and macOS.
// EXPLAINER_VIDEO_SKIP_SLOW=1 skips this file. EXPLAINER_VIDEO_KEEP=<dir> copies the stills
// and the video there for a look.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { brandFile, installFixtureBrands, pngSize, readJson, runNode, runScript, tempDir, writeJson } from "./helpers.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-hide_banner", "-version"]).status === 0;
const skip = process.env.EXPLAINER_VIDEO_SKIP_SLOW === "1" ? true : hasFfmpeg ? false : "ffmpeg is not on PATH";
const keep = process.env.EXPLAINER_VIDEO_KEEP ? path.resolve(process.env.EXPLAINER_VIDEO_KEEP) : null;

let root;
let project;
let validate;

const clips = (args) => runNode(project, [path.join("src", "engine", "cli", "clips.mjs"), ...args]);
const keepCopy = (from, name) => {
  if (!keep) return;
  const to = path.join(keep, name);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
};
const ffprobe = (file) =>
  JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }).stdout);
const refusedWith = (fn, text) => assert.throws(fn, (err) => err.name === "RefusedError" && err.message.includes(text), text);

const SECOND_BRAND = {
  name: "Second test brand",
  logo: "brands/light/logo.svg",
  colors: { background: "#1B4332", accent: "#FFD166", text: "#FFFFFF" },
  font: { source: "google", family: "Fraunces" },
  captions: { highlight: { style: "underline", thickness: 10 }, weight: 700, uppercase: true, maxWordsPerPage: { "9x16": 2 } },
  clips: { formats: ["9x16"], creditLine: false, endCard: true, endCardSeconds: 2 },
  website: "https://example.com",
};

before(
  () => {
    if (skip) return;
    root = tempDir("clips");
    project = path.join(root, "project");
    const result = runScript(["scaffold", project, "--accept-remotion-license"], { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    assert.equal(result.status, 0, `scaffold failed:\n${result.stdout}\n${result.stderr}`);
    installFixtureBrands(project);
    fs.copyFileSync(brandFile("dark"), path.join(project, "brand.json"));
    const source = path.join(root, "talk.mp4");
    const made = spawnSync(
      "ffmpeg",
      ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=25:duration=3", "-f", "lavfi", "-i", "smptebars=size=1920x1080:rate=25:duration=3", "-f", "lavfi", "-i", "sine=frequency=330:duration=6", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", source],
      { encoding: "utf8" },
    );
    assert.equal(made.status, 0, made.stderr);
    writeJson(path.join(project, "clips", "talk", "clip.json"), {
      source,
      start: 0.4,
      end: 5.6,
      cut: [{ from: 1.8, to: 2.2 }],
      language: "en",
      name: "Sam Example",
      credit: "From The Example Show, episode 1",
      focus: [{ from: 0, x: 0.3 }, { from: 3, x: 0.7 }],
      words: [{ from: 1, to: 2, replace: ["AI-workflow"] }, { from: 6, replace: [] }],
    });
  },
  { timeout: 15 * 60 * 1000 },
);

after(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

test("clip.json and the new brand fields: the good ones pass and each mistake is refused with its field", { skip }, async () => {
  validate = await import(pathToFileURL(path.join(project, "src", "engine", "model", "validate.mjs")).href);
  const { parseClip, parseBrand } = validate;
  assert.equal(parseClip({ source: "a.mp4" }).speaker, "any");
  refusedWith(() => parseClip({}), "needs a source");
  refusedWith(() => parseClip({ source: "a.mp4", start: 5, end: 2 }), "end must be later than start");
  refusedWith(() => parseClip({ source: "a.mp4", speaker: "middle" }), 'speaker is "left", "right" or "any"');
  refusedWith(() => parseClip({ source: "a.mp4", cut: [{ from: 3, to: 3 }] }), "a cut ends after it starts");
  refusedWith(() => parseClip({ source: "a.mp4", focus: [{ from: 0, x: 1.4 }] }), "focus");
  refusedWith(() => parseClip({ source: "a.mp4", title: "x" }), "title");

  const dark = readJson(brandFile("dark"));
  const brand = parseBrand({ ...dark, ...{ captions: SECOND_BRAND.captions, clips: SECOND_BRAND.clips } });
  assert.equal(brand.captions.highlight.style, "underline");
  assert.equal(brand.captions.highlight.radius, 12);
  assert.deepEqual(brand.clips.formats, ["9x16"]);
  assert.equal(parseBrand(dark).clips, undefined, "a brand without the new fields still passes");
  refusedWith(() => parseBrand({ ...dark, captions: { highlight: { style: "glow" } } }), '"box" (a filled box behind the word)');
  refusedWith(() => parseBrand({ ...dark, captions: { highlight: { color: "yellow" } } }), "captions.highlight.color colour must be a hex colour");
  refusedWith(() => parseBrand({ ...dark, captions: { weight: 750 } }), "steps of 100");
  refusedWith(() => parseBrand({ ...dark, captions: { scale: 3 } }), "captions.scale is between 0.5 and 1.6");
  refusedWith(() => parseBrand({ ...dark, captions: { position: "left" } }), '"bottom", "middle" or "top"');
  refusedWith(() => parseBrand({ ...dark, clips: { formats: ["1x1"] } }), 'clips.formats holds "9x16", "4x5" and/or "16x9"');
  refusedWith(() => parseBrand({ ...dark, clips: { endCard: "yes" } }), "endCard");
  refusedWith(() => parseBrand({ ...dark, clips: { lineScale: 4 } }), "clips.lineScale is between 0.6 and 2");
  assert.equal(parseClip({ source: "a.mp4", otherName: " Robin Host " }).otherName, "Robin Host");
});

test("prepare, shots and edit: the working copy, one camera change, the cut and the corrected words", { skip, timeout: 5 * 60 * 1000 }, () => {
  const missing = clips(["edit", path.join("clips", "talk")]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Run `clips prepare` first/);

  const prepared = clips(["prepare", path.join("clips", "talk")]);
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.match(prepared.stdout, /working copy 0\.00 to 6\.00 s at 25 fps \(copied as is\)/);
  const work = path.join(project, "clips", "talk", "work");
  assert.ok(fs.existsSync(path.join(work, "public", "clips", "clip.mp4")));

  writeJson(path.join(work, "transcript.json"), {
    backend: "test",
    model: "none",
    language: "en",
    words: [
      { word: "This", start: 0.5, end: 0.8 },
      { word: "AI", start: 0.8, end: 1.1 },
      { word: "workflow", start: 1.1, end: 1.6 },
      { word: "skipped", start: 1.9, end: 2.1 },
      { word: "is", start: 2.3, end: 2.5 },
      { word: "checked.", start: 2.5, end: 3.2 },
      { word: "Yes.", start: 3.4, end: 3.6 },
      { word: "Every", start: 3.8, end: 4.2 },
      { word: "day.", start: 4.2, end: 5.0 },
    ],
  });
  const numbered = clips(["words", path.join("clips", "talk")]);
  assert.match(numbered.stdout, /1:AI@0\.80 {2}2:workflow@1\.10/);

  const shots = clips(["shots", path.join("clips", "talk")]);
  assert.equal(shots.status, 0, shots.stderr);
  assert.match(shots.stdout, /^1 camera changes/);

  const edited = clips(["edit", path.join("clips", "talk")]);
  assert.equal(edited.status, 0, edited.stderr);
  assert.match(edited.stdout, /This AI-workflow is checked\. Every day\./);
  const data = readJson(path.join(work, "edit.json"));
  assert.equal(data.fps, 25);
  assert.equal(data.durationMs, 4800);
  assert.deepEqual(data.segments.map((s) => s.srcSec), [0.4, 2.2]);
  assert.deepEqual(data.shots.map((s) => [s.fromMs, s.faceX]), [[0, 0.3], [1400, 0.3], [2200, 0.7]]);
  assert.deepEqual(data.name, { text: "Sam Example", fromMs: 2200, toMs: 4800 });
  validate.parseClipData(data);

  writeJson(path.join(project, "clips", "wrong", "clip.json"), { source: path.join(root, "talk.mp4"), words: [{ from: 40, replace: [] }] });
  fs.cpSync(work, path.join(project, "clips", "wrong", "work"), { recursive: true });
  const wrong = clips(["edit", path.join("clips", "wrong")]);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /outside the 9 words/);
});

test("stills in three formats, and a second brand changes the font, the colours and the mark", { skip, timeout: 10 * 60 * 1000 }, () => {
  const first = clips(["stills", path.join("clips", "talk"), "--format", "all", "--no-guides"]);
  assert.equal(first.status, 0, first.stderr);
  for (const [format, width, height] of [["9x16", 1080, 1920], ["4x5", 1080, 1350], ["16x9", 1920, 1080]]) {
    const dir = path.join(project, "out", `talk-${format}-stills`);
    const files = fs.readdirSync(dir).filter((f) => /^\d\d-f\d+\.png$/.test(f));
    assert.equal(files.length, 3, `${format}: one still per shot`);
    assert.deepEqual(pngSize(path.join(dir, files[0])), { width, height });
    assert.ok(fs.existsSync(path.join(dir, "contact-sheet.png")));
  }
  const secondBrand = path.join(root, "brand-second.json");
  writeJson(secondBrand, SECOND_BRAND);
  const second = clips(["stills", path.join("clips", "talk"), "--brand", secondBrand, "--no-guides", "--out", path.join(root, "second")]);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /^9x16: 4 stills/, "the brand's own format, and one more still for the end card");
  const a = fs.readdirSync(path.join(project, "out", "talk-9x16-stills")).find((f) => f.startsWith("01-"));
  const b = fs.readdirSync(path.join(root, "second")).find((f) => f.startsWith("01-"));
  assert.ok(!fs.readFileSync(path.join(project, "out", "talk-9x16-stills", a)).equals(fs.readFileSync(path.join(root, "second", b))), "the two brands give different pictures");
  keepCopy(path.join(project, "out", "talk-9x16-stills"), "clips/first-brand-9x16");
  keepCopy(path.join(project, "out", "talk-16x9-stills"), "clips/first-brand-16x9");
  keepCopy(path.join(root, "second"), "clips/second-brand-9x16");

  const video = path.join(root, "second.mp4");
  const rendered = clips(["render", path.join("clips", "talk"), "--brand", secondBrand, "--out", video]);
  assert.equal(rendered.status, 0, rendered.stderr);
  const probed = ffprobe(video);
  const picture = probed.streams.find((s) => s.codec_type === "video");
  assert.deepEqual([picture.width, picture.height, picture.codec_name, picture.pix_fmt], [1080, 1920, "h264", "yuv420p"]);
  assert.ok(probed.streams.some((s) => s.codec_type === "audio"), "the clip keeps its sound");
  assert.ok(Math.abs(Number(probed.format.duration) - 6.8) < 0.2, "4.8 seconds of clip and 2 seconds of end card");
  keepCopy(video, "clips/second-brand-9x16.mp4");
});
