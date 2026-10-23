// Screen demos end to end: scaffold a project, check the steps, events and demo schemas,
// play a real walkthrough in Chromium against a local page this test serves itself (buttons
// and a form that is never really submitted), refuse a final action, and render stills and
// a short 4:5 ScreenDemo that ffprobe checks.
//
// Needs the network on the first run (npm, Chrome Headless Shell, Playwright's Chromium) and
// ffmpeg on PATH. EXPLAINER_VIDEO_SKIP_SLOW=1 skips this file. EXPLAINER_VIDEO_KEEP=<dir>
// copies the recording, the stills and the video there for a look.

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { FIXTURES, brandFile, installFixtureBrands, pngSize, readJson, runScript, tempDir, writeJson } from "./helpers.mjs";

const hasFfmpeg = spawnSync("ffmpeg", ["-hide_banner", "-version"]).status === 0;
const skip = process.env.EXPLAINER_VIDEO_SKIP_SLOW === "1" ? true : hasFfmpeg ? false : "ffmpeg is not on PATH";
const keep = process.env.EXPLAINER_VIDEO_KEEP ? path.resolve(process.env.EXPLAINER_VIDEO_KEEP) : null;

let root;
let project;
let server;
let base;
let validate;

/** Runs a Node script in the project without blocking the event loop, so the page server keeps answering. */
const runAsync = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: project, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
const screen = (args) => runAsync([path.join("src", "engine", "cli", "screen.mjs"), ...args]);
const keepCopy = (from, name) => {
  if (!keep) return;
  const to = path.join(keep, name);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true });
};
const ffprobe = (file) =>
  JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }).stdout);

before(
  async () => {
    if (skip) return;
    root = tempDir("screen");
    project = path.join(root, "project");
    const result = runScript(["scaffold", project, "--accept-remotion-license"], { stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    assert.equal(result.status, 0, `scaffold failed:\n${result.stdout}\n${result.stderr}`);
    installFixtureBrands(project);
    const install = spawnSync(process.execPath, [path.join(project, "node_modules", "playwright", "cli.js"), "install", "chromium"], {
      cwd: project,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    assert.equal(install.status, 0, `playwright install chromium failed:\n${install.stdout}\n${install.stderr}`);
    const page = fs.readFileSync(path.join(FIXTURES, "walkthrough", "index.html"));
    server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(page);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    validate = await import(pathToFileURL(path.join(project, "src", "engine", "model", "validate.mjs")).href);
  },
  { timeout: 15 * 60 * 1000 },
);

after(() => {
  if (server) server.close();
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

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

// ---------------------------------------------------------------- schemas

const walkthrough = () => ({
  url: `${base}/index.html`,
  blur: [{ selector: "#email" }],
  steps: [
    { action: "click", target: { role: "button", name: "New invoice" }, label: "Start a new invoice" },
    { action: "click", target: { role: "button", name: "Detailed" }, label: "Choose a template" },
    { action: "type", target: { selector: "#customer" }, text: "Acme Ltd", label: "Fill in the customer" },
    { action: "hover", target: { text: "Send invoice" } },
    { action: "scroll", by: 700, label: "Scroll through the notes" },
    { action: "scroll", to: { selector: "#end" } },
    { action: "wait", seconds: 0.6 },
  ],
});

test("steps.json: a good walkthrough passes with its defaults", { skip }, () => {
  const walk = validate.parseSteps(walkthrough());
  assert.deepEqual(walk.viewport, { width: 1920, height: 1080 });
  assert.equal(walk.pace, "normal");
  assert.equal(walk.steps.length, 7);
  assert.doesNotThrow(() =>
    validate.parseSteps({ ...walkthrough(), steps: [{ action: "click", target: { text: "Delete draft" }, confirmedByUser: true }] }),
  );
  assert.doesNotThrow(() => validate.parseSteps({ ...walkthrough(), login: { url: "https://app.example.com/login", check: { role: "button", name: "Account" } } }));
});

test("steps.json: unsafe and malformed steps are refused", { skip }, () => {
  const w = walkthrough();
  const one = (step) => ({ ...w, steps: [step] });
  refusedWith(() => validate.parseSteps(one({ action: "click", target: { role: "button", name: "Buy now" } })), "payment or purchase");
  refusedWith(() => validate.parseSteps(one({ action: "click", target: { role: "button", name: "Afrekenen" }, confirmedByUser: true })), "also not with confirmedByUser");
  refusedWith(() => validate.parseSteps(one({ action: "click", target: { role: "button", name: "Publish post" } })), '"confirmedByUser": true');
  refusedWith(() => validate.parseSteps(one({ action: "press", key: "Enter", label: "Verstuur het formulier" })), "final action");
  refusedWith(() => validate.parseSteps(one({ action: "type", target: { selector: "#password" }, text: "hunter2" })), "credential field");
  refusedWith(() => validate.parseSteps(one({ action: "type", target: { selector: "#note" }, text: "4111 1111 1111 1111" })), "card number");
  refusedWith(() => validate.parseSteps(one({ action: "goto", url: "https://shop.example.com/checkout" })), "payment page");
  refusedWith(() => validate.parseSteps({ ...w, url: "file:///etc/hosts" }), "http or https");
  refusedWith(() => validate.parseSteps(one({ action: "click", target: { name: "Save" } })), "a target is");
  refusedWith(() => validate.parseSteps(one({ action: "drag", target: { text: "x" } })), "action must be one of");
  refusedWith(() => validate.parseSteps(one({ action: "scroll", by: 100, to: { text: "x" } })), "not both");
  refusedWith(() => validate.parseSteps(one({ action: "wait", seconds: 60 })), "at most 30 seconds");
  refusedWith(() => validate.parseSteps(one({ action: "press", key: "F12" })), "key is one of");
  refusedWith(() => validate.parseSteps({ ...w, blur: [{ selector: "a { color: red }" }] }), "may not contain");
  refusedWith(() => validate.parseSteps({ ...w, steps: [] }), "at least one step");
  refusedWith(() => validate.parseSteps({ ...w, stepz: [] }), "stepz");
});

const goodEvents = () => ({
  version: 1,
  source: "desktop",
  video: "recording.mp4",
  width: 1280,
  height: 800,
  duration: 12,
  start: 0.1,
  end: 11.8,
  cursor: [
    { t: 0.1, x: 10, y: 10 },
    { t: 0.2, x: 20, y: 15 },
  ],
  clicks: [{ t: 3, x: 400, y: 300 }],
  steps: [{ index: 0, action: "click", start: 3, t: 3, end: 3, box: null, point: { x: 400, y: 300 } }],
});

test("events.json and demo.json: good input passes, bad input is refused", { skip }, () => {
  const events = validate.parseEvents(goodEvents());
  assert.deepEqual(events.blur, []);
  refusedWith(() => validate.parseEvents(undefined), "Record one with");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), end: 0.05 }), "end comes after start");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), end: 40 }), "past the end of the recording");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), cursor: [{ t: 2, x: 0, y: 0 }, { t: 1, x: 0, y: 0 }] }), "in time order");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), clicks: [{ t: 1, x: 5000, y: 10 }] }), "outside the 1280x800 recording");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), video: "../elsewhere.mp4" }), "file name next to events.json");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), steps: [{ index: 0, action: "click", start: 4, t: 3, end: 3 }] }), "start <= t <= end");
  refusedWith(() => validate.parseEvents({ ...goodEvents(), version: 2 }), "version is 1");

  const demo = validate.parseDemo(undefined);
  assert.equal(demo.fps, 30);
  assert.equal(demo.zoom.enabled, true);
  assert.equal(demo.cursor.size, 1);
  assert.equal(validate.parseDemo({ fps: 60, labels: [{ text: "Klik hier", click: 0, zoom: false }] }).labels.length, 1);
  refusedWith(() => validate.parseDemo({ fps: 25 }), "fps is 30 or 60");
  refusedWith(() => validate.parseDemo({ labels: [{ text: "x", at: 1, click: 0 }] }), "not both");
  refusedWith(() => validate.parseDemo({ labels: [{ text: "x".repeat(61), at: 1 }] }), "at most 60 characters");
  refusedWith(() => validate.parseDemo({ zoom: { scale: 4 } }), "zoom.scale");
  refusedWith(() => validate.parseDemo({ blur: [{ x: 0, y: 0, width: 10, height: 10, from: 5, to: 2 }] }), "ends after it starts");
});

// ---------------------------------------------------------------- doctor and a real walkthrough

test("doctor reports that web demos are ready", { skip, timeout: 2 * 60 * 1000 }, async () => {
  const result = await screen(["doctor", "--json"]);
  const report = JSON.parse(result.stdout);
  assert.equal(report.playwright, "1.63.0");
  assert.equal(report.chromium.installed, true);
  assert.equal(report.ready.web, true, result.stdout);
  assert.ok("desktop" in report.ready && "screenCapture" in report);
});

test("a real walkthrough plays at a human pace and logs steps, clicks and the cursor in sync", { skip, timeout: 5 * 60 * 1000 }, async () => {
  const dir = path.join(project, "walkthroughs", "invoice");
  writeJson(path.join(dir, "steps.json"), walkthrough());
  const result = await screen(["web", dir]);
  assert.equal(result.status, 0, result.stderr);
  const events = validate.parseEvents(readJson(path.join(dir, "events.json")));
  assert.equal(events.source, "web");
  assert.deepEqual([events.width, events.height], [1920, 1080]);
  assert.equal(events.steps.length, 7);
  assert.equal(events.clicks.length, 3, "two clicks and the click into the field");
  assert.ok(events.cursor.length > 50, "the mouse moves are logged");
  assert.ok(events.start > 0.3, "the sync flash before the first page is cut off");
  assert.ok(events.end - events.start > 8, "a human pace: the walkthrough takes its time");
  const [first, second, typing, hover] = events.steps;
  assert.ok(first.box && first.point, "a click knows its target box and click point");
  assert.ok(first.point.x >= first.box.x && first.point.x <= first.box.x + first.box.width);
  assert.ok(second.t - first.t > 1, "steps do not rush");
  assert.ok(typing.end - typing.t > 0.4, "typing takes time per key");
  assert.equal(hover.action, "hover");
  assert.equal(events.steps[5].box !== null, true, "scrolling to a target records its box");
  for (const click of events.clicks) {
    const before = events.cursor.filter((c) => c.t <= click.t).pop();
    assert.ok(before && Math.hypot(before.x - click.x, before.y - click.y) < 2, "the cursor has arrived on the click point before the click");
  }
  const video = ffprobe(path.join(dir, "recording.mp4")).streams.find((s) => s.codec_type === "video");
  assert.equal(video.codec_name, "h264");
  assert.ok(Math.abs(Number(ffprobe(path.join(dir, "recording.mp4")).format.duration) - events.duration) < 0.1);
  assert.ok(!fs.existsSync(path.join(dir, "work", "raw")), "the raw Playwright video is cleaned up");
  keepCopy(dir, "walkthrough-invoice");
});

test("the runner stops before a final action that the steps file did not confirm", { skip, timeout: 3 * 60 * 1000 }, async () => {
  const dir = path.join(project, "walkthroughs", "send");
  writeJson(path.join(dir, "steps.json"), {
    url: `${base}/index.html`,
    steps: [
      { action: "type", target: { selector: "#customer" }, text: "Acme Ltd" },
      { action: "click", target: { selector: "#invoice button" } },
    ],
  });
  const result = await screen(["web", dir]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Stopped before step 2: it looks like a final action \("send"\)/);
  assert.match(result.stderr, /confirmedByUser/);
  assert.ok(!fs.existsSync(path.join(dir, "events.json")) && !fs.existsSync(path.join(dir, "recording.mp4")), "nothing was saved");
});

// ---------------------------------------------------------------- rendering

test("stills: one per step plus title and closing, and a contact sheet", { skip, timeout: 5 * 60 * 1000 }, async () => {
  const dir = path.join(project, "walkthroughs", "invoice");
  writeJson(path.join(dir, "demo.json"), {
    title: { title: "A new invoice in three steps", kicker: "Demo" },
    closing: { text: "Try it yourself.", url: "example.com/invoices" },
    titleSeconds: 2,
    closingSeconds: 2,
    blur: [{ x: 1500, y: 290, width: 300, height: 50, from: 2, to: 6 }],
  });
  const out = path.join(root, "stills");
  const result = await screen(["stills", dir, "--format", "16x9", "--brand", brandFile("dark"), "--out", out]);
  assert.equal(result.status, 0, result.stderr);
  const files = fs.readdirSync(out).sort();
  assert.deepEqual(files, ["00-title.png", "01-click.png", "02-click.png", "03-type.png", "04-hover.png", "05-scroll.png", "06-scroll.png", "07-wait.png", "99-closing.png", "contact-sheet.png"]);
  assert.deepEqual(Object.values(pngSize(path.join(out, "01-click.png"))), [1920, 1080]);
  const sheet = pngSize(path.join(out, "contact-sheet.png"));
  assert.ok(sheet.width > 1900 && sheet.height > 1000, `contact sheet ${sheet.width}x${sheet.height}`);
  keepCopy(out, "stills-16x9");
});

test("a short 4:5 ScreenDemo renders as H.264 with the cards and the recording", { skip, timeout: 10 * 60 * 1000 }, async () => {
  const dir = path.join(project, "walkthroughs", "invoice");
  const events = readJson(path.join(dir, "events.json"));
  const demo = readJson(path.join(dir, "demo.json"));
  writeJson(path.join(dir, "demo.json"), { ...demo, trim: { start: events.start, end: Math.min(events.end, events.start + 8) } });
  const output = path.join(root, "invoice-4x5.mp4");
  const result = await screen(["render", dir, "--format", "4x5", "--brand", brandFile("dark"), "--out", output]);
  assert.equal(result.status, 0, result.stderr);
  const probe = ffprobe(output);
  const video = probe.streams.find((s) => s.codec_type === "video");
  assert.equal(video.codec_name, "h264");
  assert.deepEqual([video.width, video.height], [1080, 1350]);
  assert.match(video.pix_fmt, /^yuvj?420p$/, "4:2:0, like every render of this engine");
  assert.equal(video.r_frame_rate, "30/1");
  const expected = 2 + Math.min(events.end - events.start, 8) + 2;
  assert.ok(Math.abs(Number(probe.format.duration) - expected) < 0.15, `duration ${probe.format.duration} vs ${expected}`);
  keepCopy(output, "invoice-4x5.mp4");
});

test("a render without a recording is refused with the reason", { skip, timeout: 2 * 60 * 1000 }, async () => {
  const dir = path.join(project, "walkthroughs", "empty");
  fs.mkdirSync(dir, { recursive: true });
  const result = await screen(["render", dir, "--format", "16x9", "--brand", brandFile("dark")]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /there is no recording yet/);
});
