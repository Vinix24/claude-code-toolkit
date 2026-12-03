#!/usr/bin/env node
// Screen demos: record a website walkthrough (the browser is driven from steps.json) or a
// desktop demonstration (the user drives, this records), then render a polished demo with
// zoom on clicks, the demo's own cursor, step labels and the brand, in 16:9, 4:5 and 9:16.
//
//   node src/engine/cli/screen.mjs doctor  [--display 0] [--json]
//   node src/engine/cli/screen.mjs web     walkthroughs/<name> [--login] [--headed]
//   node src/engine/cli/screen.mjs desktop walkthroughs/<name> [--seconds 30] [--display 0] [--region x,y,w,h]
//                                           [--fps 30|60] [--countdown 3] [--no-cursor-log] [--replace]
//   node src/engine/cli/screen.mjs stills  walkthroughs/<name> [--format 16x9|4x5|9x16|all] [--out dir] [--guides]
//   node src/engine/cli/screen.mjs render  walkthroughs/<name> [--format 16x9|4x5|9x16|all] [--out file.mp4]
//
// A walkthrough folder holds steps.json (web), events.json and recording.mp4 (written by a
// recording), and optionally demo.json (title and closing cards, zoom, labels, blur, trim).
// Built for macOS, Windows and Linux; tested on macOS only.
//
// Exit codes: 0 done, 1 refused or failed, 2 usage error.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  ROOT,
  Refusal,
  UsageError,
  asRefusal,
  bundleProject,
  importEngine,
  labelOf,
  loadBrand,
  megabytes,
  openRenderBrowser,
  parseArgs,
  readJson,
  renderFrame,
  renderVideo,
  reportFailure,
  selectWithProps,
} from "./lib/project.mjs";
import { findTools, installHint } from "./lib/media.mjs";
import { INSTALL_CHROMIUM, PLAYWRIGHT_VERSION, chromiumStatus, playwrightCache, runWalkthrough } from "./lib/web-runner.mjs";
import { SCREEN_PERMISSION, findPython, loggerProbe, parseRegion, recordDesktop, screenCheck } from "./lib/desktop.mjs";

const { SCREEN_FORMATS, SCREEN_FORMAT_NAMES } = await importEngine("model", "formats.mjs");
const { parseSteps, parseEvents, parseDemo, parseScreenDemo } = await importEngine("model", "validate.mjs");
const { buildScreenDemo, screenTimeline, frameOfRecording } = await importEngine("model", "screen-props.mjs");
const { resolvePalettes } = await importEngine("model", "palette.mjs");

const ENTRY = path.join(ROOT, "src", "engine", "screen", "entry.tsx");

const USAGE = `Usage:
  node src/engine/cli/screen.mjs doctor  [--display 0] [--json]
  node src/engine/cli/screen.mjs web     walkthroughs/<name> [--login] [--headed]
  node src/engine/cli/screen.mjs desktop walkthroughs/<name> [--seconds 30] [--display 0] [--region x,y,w,h] [--fps 30|60] [--countdown 3] [--no-cursor-log] [--replace]
  node src/engine/cli/screen.mjs stills  walkthroughs/<name> [--format 16x9|4x5|9x16|all] [--out dir] [--guides] [--brand brand.json]
  node src/engine/cli/screen.mjs render  walkthroughs/<name> [--format 16x9|4x5|9x16|all] [--out file.mp4] [--brand brand.json]`;

const walkthroughDir = (value) => {
  if (!value) {
    throw new UsageError("name the walkthrough folder, for example walkthroughs/new-invoice");
  }
  const dir = path.resolve(value);
  const name = path.basename(dir);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$/.test(name)) {
    throw new UsageError("the walkthrough folder name uses letters, digits, dot, dash and underscore, such as new-invoice");
  }
  return { dir, name };
};

const formatsFrom = (value = "16x9") => {
  if (value === "all") {
    return SCREEN_FORMAT_NAMES;
  }
  const list = String(value).split(",").map((v) => v.trim());
  for (const format of list) {
    if (!(format in SCREEN_FORMATS)) {
      throw new UsageError(`--format is 16x9, 4x5, 9x16, a comma list of those, or all; not "${format}"`);
    }
  }
  return list;
};

// ---------------------------------------------------------------- doctor

const doctor = async ({ options }) => {
  const display = Number(options.display ?? 0);
  const tools = findTools();
  const pkg = readJson(path.join(ROOT, "node_modules", "playwright", "package.json"));
  let chromium = { installed: false, executable: null };
  if (pkg) {
    chromium = await chromiumStatus();
  }
  const python = findPython();
  const logger = loggerProbe(python);
  const screen = tools.ffmpeg ? screenCheck({ display }) : { ok: false, reason: "ffmpeg is missing" };
  const macPermission = process.platform === "darwin" ? logger.screenCapture ?? null : null;
  const report = {
    platform: `${process.platform}-${process.arch}`,
    ffmpeg: tools.ffmpeg,
    ffprobe: tools.ffprobe,
    libx264: tools.libx264,
    playwright: pkg?.version ?? null,
    chromium: { ...chromium, cache: playwrightCache() },
    python: python ? `${python.program}${python.pre.length ? ` ${python.pre.join(" ")}` : ""}` : null,
    cursorLogger: logger,
    screenCapture: { ...screen, permission: macPermission },
  };
  report.ready = {
    web: Boolean(tools.ffmpeg && tools.ffprobe && tools.libx264 && pkg && chromium.installed),
    desktop: Boolean(tools.ffmpeg && tools.ffprobe && tools.libx264 && screen.ok && macPermission !== false && !logger.screenLocked),
    cursor: Boolean(logger.position),
    clicks: Boolean(logger.position && logger.buttons),
  };
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const line = (label, value) => console.log(`${label.padEnd(16)}${value}`);
    line("platform", report.platform);
    line("ffmpeg", tools.ffmpeg ?? `missing; install with: ${installHint()}`);
    line("ffprobe", tools.ffprobe ?? "missing (comes with ffmpeg)");
    line("playwright", pkg ? pkg.version : `missing; run npm install (package.json pins ${PLAYWRIGHT_VERSION})`);
    line("chromium", chromium.installed ? `installed (${chromium.executable})` : `not installed; ${INSTALL_CHROMIUM}`);
    line("python", report.python ?? "missing (only needed for the cursor log of desktop recordings)");
    line(
      "cursor log",
      logger.position
        ? `${logger.backend}: position${logger.buttons ? " and left button" : " only (no clicks)"}, no extra permission needed`
        : `not available: ${logger.reason ?? "unknown"}. Desktop recordings then have no cursor, clicks or zoom.`,
    );
    if (logger.screenLocked) {
      line("screen", "locked: a recording now shows only the lock screen; unlock first");
    }
    if (process.platform === "darwin" && logger.accessibility !== undefined && logger.accessibility !== null) {
      line("accessibility", `${logger.accessibility ? "granted" : "not granted"} (not needed: the cursor log does not use it)`);
    }
    line(
      "screen capture",
      screen.ok ? `ok (${screen.grabber}, ${screen.width}x${screen.height}, ${screen.frames} frames in 1 s)` : `not working: ${screen.reason}`,
    );
    if (macPermission === false || (process.platform === "darwin" && !screen.ok)) {
      for (const help of SCREEN_PERMISSION()) {
        console.log(`                ${help}`);
      }
    } else if (!screen.ok && screen.help) {
      for (const help of screen.help) {
        console.log(`                ${help}`);
      }
    }
    line("web demos", report.ready.web ? "ready" : "not ready (see above)");
    line("desktop demos", report.ready.desktop ? "ready" : "not ready (see above)");
  }
  if (!report.ready.web && !report.ready.desktop) {
    process.exitCode = 1;
  }
};

// ---------------------------------------------------------------- recording

const web = async ({ positionals, options }) => {
  const { dir, name } = walkthroughDir(positionals[0]);
  const stepsFile = path.join(dir, "steps.json");
  if (!fs.existsSync(stepsFile)) {
    throw new Refusal("Refused: there is no steps file.", [`${labelOf(stepsFile)} does not exist.`]);
  }
  let walk;
  try {
    walk = parseSteps(readJson(stepsFile, labelOf(stepsFile)), labelOf(stepsFile));
  } catch (err) {
    throw asRefusal(err);
  }
  console.error(`Playing ${walk.steps.length} step(s) of ${labelOf(stepsFile)} in Chromium at ${walk.viewport.width}x${walk.viewport.height}.`);
  const { events, output } = await runWalkthrough({ dir, name, walk, headed: Boolean(options.headed), forceLogin: Boolean(options.login) });
  console.log(`${labelOf(output)}  (${events.width}x${events.height}, ${(events.end - events.start).toFixed(1)} s used of ${events.duration.toFixed(1)} s)`);
  console.log(`${labelOf(path.join(dir, "events.json"))}  (${events.steps.length} steps, ${events.clicks.length} clicks, ${events.cursor.length} cursor samples)`);
};

const desktop = async ({ positionals, options }) => {
  const { dir } = walkthroughDir(positionals[0]);
  if (fs.existsSync(path.join(dir, "events.json")) && !options.replace) {
    throw new Refusal("Refused: this folder already has a recording.", [`${labelOf(path.join(dir, "events.json"))} exists. Pass --replace to record over it.`]);
  }
  const fps = Number(options.fps ?? 30);
  if (fps !== 30 && fps !== 60) {
    throw new UsageError("--fps is 30 or 60");
  }
  const seconds = options.seconds === undefined ? undefined : Number(options.seconds);
  if (seconds !== undefined && !(seconds >= 1 && seconds <= 3600)) {
    throw new UsageError("--seconds is from 1 to 3600");
  }
  const display = Number(options.display ?? 0);
  if (!Number.isInteger(display) || display < 0) {
    throw new UsageError("--display is the number of a display, from 0");
  }
  const countdown = Number(options.countdown ?? 3);
  fs.mkdirSync(dir, { recursive: true });
  const { events, output } = await recordDesktop({
    dir,
    seconds,
    display,
    region: parseRegion(options.region),
    fps,
    cursorLog: !options["no-cursor-log"],
    countdown: Number.isFinite(countdown) ? Math.max(0, Math.min(10, Math.round(countdown))) : 3,
  });
  console.log(`${labelOf(output)}  (${events.width}x${events.height}, ${events.duration.toFixed(1)} s)`);
  console.log(
    `${labelOf(path.join(dir, "events.json"))}  (${events.cursor.length} cursor samples, ${events.clicks.length} clicks${events.cursor.length === 0 ? "; no cursor log" : ""})`,
  );
};

// ---------------------------------------------------------------- rendering

const loadDemo = async (dir, name, options) => {
  const eventsFile = path.join(dir, "events.json");
  const demoFile = path.join(dir, "demo.json");
  let events;
  let demo;
  try {
    events = parseEvents(readJson(eventsFile, labelOf(eventsFile)), labelOf(eventsFile));
    demo = parseDemo(readJson(demoFile, labelOf(demoFile)), labelOf(demoFile));
  } catch (err) {
    throw asRefusal(err);
  }
  const video = path.join(dir, events.video);
  if (!fs.existsSync(video)) {
    throw new Refusal("Refused: the recording is missing.", [`${labelOf(video)} does not exist. Record again with \`screen web\` or \`screen desktop\`.`]);
  }
  if (demo.trim && (demo.trim.end ?? events.end) <= (demo.trim.start ?? events.start)) {
    throw new Refusal("Refused: demo.json > trim leaves nothing to show.", [`The recording runs from ${events.start} to ${events.end} s.`]);
  }
  const brand = await loadBrand(path.resolve(options.brand ?? path.join(ROOT, "brand.json")));
  const src = `screen-recordings/${name}.mp4`;
  let data;
  try {
    data = parseScreenDemo(buildScreenDemo({ events, demo, src }), `${name} (events.json and demo.json)`);
  } catch (err) {
    throw asRefusal(err);
  }
  const publicDir = path.join(dir, "work", "public");
  const source = path.join(ROOT, "public");
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });
  if (fs.existsSync(source)) {
    fs.cpSync(source, publicDir, { recursive: true });
  }
  const target = path.join(publicDir, ...src.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.linkSync(video, target);
  } catch {
    fs.copyFileSync(video, target);
  }
  return { events, demo, data, brand, publicDir };
};

const withScreen = async (positionals, options, work) => {
  const { dir, name } = walkthroughDir(positionals[0]);
  const loaded = await loadDemo(dir, name, options);
  const serveUrl = await bundleProject({ publicDir: loaded.publicDir, entryPoint: ENTRY });
  const browser = await openRenderBrowser();
  try {
    return await work({ dir, name, ...loaded, serveUrl, browser, inputProps: { brand: loaded.brand, demo: loaded.data, safeZoneGuide: Boolean(options.guides) } });
  } finally {
    await browser.close({ silent: true });
  }
};

/** One frame per step: just after the action, when a zoom is full. Title and closing too. */
const stillFrames = (data, events, fps) => {
  const timeline = screenTimeline(data, fps);
  const frames = [];
  if (timeline.title > 0) {
    frames.push({ name: "00-title", frame: Math.max(0, timeline.title - Math.round(0.6 * fps)), step: false });
  }
  const inside = (t) => t >= data.video.start && t < data.video.end;
  const steps = events.steps.filter((s) => inside(s.t));
  if (steps.length > 0) {
    for (const step of steps) {
      const at = Math.min(data.video.end - 1 / fps, step.action === "type" ? step.end : step.t + 0.15);
      frames.push({ name: `${String(step.index + 1).padStart(2, "0")}-${step.action}`, frame: frameOfRecording(data, fps, at), step: true });
    }
  } else {
    for (const share of [0.25, 0.5, 0.75]) {
      const at = data.video.start + (data.video.end - data.video.start) * share;
      frames.push({ name: `recording-${Math.round(share * 100)}`, frame: frameOfRecording(data, fps, at), step: true });
    }
  }
  if (timeline.closing > 0) {
    frames.push({ name: "99-closing", frame: timeline.total - 1, step: false });
  }
  return frames;
};

/** A grid of the step stills, on the brand background. */
const contactSheet = (files, output, background, format) => {
  const dir = fs.mkdtempSync(path.join(path.dirname(output), ".sheet-"));
  try {
    files.forEach((file, i) => fs.copyFileSync(file, path.join(dir, `${String(i).padStart(3, "0")}.png`)));
    const columns = Math.min(format === "16x9" ? 3 : 4, files.length);
    const rows = Math.ceil(files.length / columns);
    const width = format === "16x9" ? 640 : 432;
    const result = spawnSync(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        "1",
        "-i",
        path.join(dir, "%03d.png"),
        "-vf",
        `scale=${width}:-2:flags=lanczos,tile=${columns}x${rows}:padding=16:margin=24:color=0x${background.slice(1)}`,
        "-frames:v",
        "1",
        "-update",
        "1",
        output,
      ],
      { encoding: "utf8" },
    );
    if (result.status !== 0) {
      throw new Refusal("Refused: the contact sheet could not be made.", [(result.stderr || "ffmpeg failed").trim()]);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return output;
};

const stills = async ({ positionals, options }) => {
  const formats = formatsFrom(options.format);
  await withScreen(positionals, options, async ({ name, data, events, brand, serveUrl, browser, inputProps }) => {
    const background = resolvePalettes(brand).default.background;
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `screen-${format}`, inputProps, browser });
      const dir = options.out ? path.resolve(options.out, formats.length > 1 ? format : "") : path.join(ROOT, "out", `${name}-${format}-stills`);
      fs.rmSync(dir, { recursive: true, force: true });
      const stepFiles = [];
      for (const still of stillFrames(data, events, composition.fps)) {
        const file = path.join(dir, `${still.name}.png`);
        await renderFrame({ serveUrl, composition, inputProps, browser, frame: Math.min(composition.durationInFrames - 1, Math.max(0, still.frame)), output: file });
        console.log(file);
        if (still.step) {
          stepFiles.push(file);
        }
      }
      if (stepFiles.length > 0) {
        console.log(contactSheet(stepFiles, path.join(dir, "contact-sheet.png"), background, format));
      }
    }
  });
};

const render = async ({ positionals, options }) => {
  const formats = formatsFrom(options.format);
  if (options.out && formats.length > 1) {
    throw new UsageError("--out names one file; render one format at a time when you use it");
  }
  await withScreen(positionals, options, async ({ name, serveUrl, browser, inputProps }) => {
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `screen-${format}`, inputProps, browser });
      const output = options.out ? path.resolve(options.out) : path.join(ROOT, "out", `${name}-${format}.mp4`);
      await renderVideo({ serveUrl, composition, inputProps, browser, outputLocation: output, label: format });
      const seconds = (composition.durationInFrames / composition.fps).toFixed(1);
      console.log(`${output}  (${composition.width}x${composition.height}, ${composition.fps} fps, ${seconds} s, ${megabytes(output)} MB)`);
    }
  });
};

const COMMANDS = { doctor, web, desktop, stills, render };

try {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || !(command in COMMANDS)) {
    throw new UsageError(command ? `unknown command "${command}"\n${USAGE}` : USAGE);
  }
  await COMMANDS[command](parseArgs(rest, ["json", "login", "headed", "no-cursor-log", "replace", "guides"]));
} catch (err) {
  reportFailure(err);
}
