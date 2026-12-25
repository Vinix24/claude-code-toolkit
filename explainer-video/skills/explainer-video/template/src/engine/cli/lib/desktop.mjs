// Desktop recording: the user demonstrates a program, this records the screen with ffmpeg
// from PATH and, in parallel, logs the cursor with cursor_logger.py. Both use the wall
// clock: ffmpeg stamps every frame with it (-use_wallclock_as_timestamps), the logger
// stamps every sample, so the cursor lines up with the video without guessing.
//
// macOS: avfoundation, without the system cursor. Needs Screen Recording permission for the
// app that runs Claude Code; this tool only checks for it and explains how to grant it.
// Windows: ddagrab when the ffmpeg build has it, else gdigrab, both without the cursor.
// Linux: x11grab in an X11 session, without the cursor. Wayland is not supported.
//
// Built for all three; tested on macOS only.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { ROOT, Refusal, UsageError } from "./project.mjs";
import { probe, requireTools, runFfmpeg } from "./media.mjs";

const LOGGER = path.join(ROOT, "src", "engine", "cli", "cursor_logger.py");

const pythonCandidates = () => {
  if (process.env.EXPLAINER_VIDEO_PYTHON) return [[process.env.EXPLAINER_VIDEO_PYTHON]];
  return process.platform === "win32" ? [["py", "-3"], ["python"]] : [["python3"], ["python"]];
};

/** Python 3 from PATH, or null. */
export const findPython = () => {
  for (const [program, ...pre] of pythonCandidates()) {
    const result = spawnSync(program, [...pre, "-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
    if (!result.error && result.status === 0 && result.stdout.trim() === "3") {
      return { program, pre };
    }
  }
  return null;
};

/** What the cursor logger can do on this machine: backend, position, button, displays, permissions. */
export const loggerProbe = (python) => {
  if (!python) {
    return { backend: null, reason: "Python 3 was not found", position: false, buttons: false, displays: [] };
  }
  const result = spawnSync(python.program, [...python.pre, "-I", LOGGER, "probe"], { encoding: "utf8" });
  try {
    return JSON.parse(result.stdout.trim().split("\n").pop());
  } catch {
    return { backend: null, reason: (result.stderr || "the cursor logger gave no answer").trim(), position: false, buttons: false, displays: [] };
  }
};

/** The app that runs this terminal, for the permission message. */
export const terminalApp = () => {
  const names = {
    Apple_Terminal: "Terminal",
    "iTerm.app": "iTerm2",
    ghostty: "Ghostty",
    vscode: "Visual Studio Code",
    WezTerm: "WezTerm",
    WarpTerminal: "Warp",
  };
  const program = process.env.TERM_PROGRAM ?? "";
  if (program === "tmux" || process.env.TMUX) {
    return "the terminal app that tmux runs in";
  }
  return names[program] ?? "the app you run Claude Code in (Terminal, iTerm2, Ghostty, Visual Studio Code or another)";
};

export const SCREEN_PERMISSION = () => [
  `macOS needs Screen Recording permission for ${terminalApp()}.`,
  "Grant it yourself in System Settings > Privacy & Security > Screen & System Audio Recording: switch it on for that app, then quit and reopen the app.",
  "This tool never changes that setting.",
];

const hasFilter = (name) => {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  return result.status === 0 && new RegExp(`\\s${name}\\s`).test(result.stdout);
};

/**
 * ffmpeg input arguments for the screen, without the system cursor, stamped with the wall
 * clock. A crop is in pixels of the captured display.
 * @param {{display: number, fps: number, crop: {x: number, y: number, width: number, height: number} | null}} options
 */
export const captureInput = ({ display, fps, crop }) => {
  if (process.platform === "darwin") {
    return {
      grabber: "avfoundation",
      args: ["-f", "avfoundation", "-capture_cursor", "0", "-capture_mouse_clicks", "0", "-framerate", String(fps), "-use_wallclock_as_timestamps", "1", "-i", `Capture screen ${display}:none`],
      filters: crop ? [`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`] : [],
    };
  }
  if (process.platform === "win32") {
    if (hasFilter("ddagrab")) {
      const region = crop ? `:offset_x=${crop.x}:offset_y=${crop.y}:video_size=${crop.width}x${crop.height}` : "";
      return {
        grabber: "ddagrab",
        args: ["-f", "lavfi", "-use_wallclock_as_timestamps", "1", "-i", `ddagrab=output_idx=${display}:draw_mouse=0:framerate=${fps}${region}`],
        filters: ["hwdownload", "format=bgra"],
      };
    }
    const region = crop ? ["-offset_x", String(crop.x), "-offset_y", String(crop.y), "-video_size", `${crop.width}x${crop.height}`] : [];
    return {
      grabber: "gdigrab",
      args: ["-f", "gdigrab", "-draw_mouse", "0", "-framerate", String(fps), "-use_wallclock_as_timestamps", "1", ...region, "-i", "desktop"],
      filters: [],
    };
  }
  const screen = process.env.DISPLAY ?? ":0";
  const region = crop ? ["-video_size", `${crop.width}x${crop.height}`] : [];
  return {
    grabber: "x11grab",
    args: ["-f", "x11grab", "-draw_mouse", "0", "-framerate", String(fps), "-use_wallclock_as_timestamps", "1", ...region, "-i", crop ? `${screen}+${crop.x},${crop.y}` : screen],
    filters: [],
  };
};

/** Refusals that hold before any capture: Wayland, missing tools. */
const platformRefusal = () => {
  if (process.platform === "linux" && (process.env.XDG_SESSION_TYPE ?? "").toLowerCase() === "wayland") {
    return new Refusal("Refused: this is a Wayland session; ffmpeg's x11grab only records X11 sessions.", [
      "Log in with an X11 session (on Ubuntu: 'Ubuntu on Xorg' on the login screen), or record with your desktop's own screen recorder and use that clip.",
    ]);
  }
  if (process.platform === "linux" && !process.env.DISPLAY) {
    return new Refusal("Refused: no X display ($DISPLAY is empty).", ["Run this in your desktop session, not over SSH without X forwarding."]);
  }
  return null;
};

/**
 * Records one second of the screen to a temporary file and reports what came out. On macOS
 * a missing Screen Recording permission shows up here (and in the logger's preflight).
 */
export const screenCheck = ({ display = 0 } = {}) => {
  const refusal = platformRefusal();
  if (refusal) {
    return { ok: false, reason: refusal.message, help: refusal.problems };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "screen-check-"));
  const file = path.join(dir, "check.mkv");
  try {
    const input = captureInput({ display, fps: 30, crop: null });
    const filters = [...input.filters, "format=yuv420p"].join(",");
    const result = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", ...input.args, "-t", "1", "-vf", filters, "-c:v", "libx264", "-preset", "ultrafast", "-y", file], {
      encoding: "utf8",
      timeout: 20_000,
      // ffmpeg catches SIGTERM and then keeps waiting for a screen that never answers.
      killSignal: "SIGKILL",
    });
    if (result.status !== 0 || !fs.existsSync(file)) {
      return { ok: false, grabber: input.grabber, reason: (result.stderr || result.error?.message || "ffmpeg failed").trim().split("\n").slice(-3).join(" ") };
    }
    const frames = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames,width,height", "-of", "json", file], {
      encoding: "utf8",
    });
    const stream = JSON.parse(frames.stdout || "{}").streams?.[0] ?? {};
    const count = Number(stream.nb_read_frames ?? 0);
    return { ok: count > 0, grabber: input.grabber, frames: count, width: stream.width, height: stream.height, reason: count > 0 ? "" : "the capture has no frames" };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

/** Parses "x,y,width,height". */
export const parseRegion = (value) => {
  if (value === undefined) {
    return null;
  }
  const parts = String(value).split(",").map((n) => Number(n.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n)) || parts[2] < 16 || parts[3] < 16 || parts[0] < 0 || parts[1] < 0) {
    throw new UsageError("--region is x,y,width,height in screen coordinates, such as 100,80,1280,800");
  }
  return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
};

const even = (n) => Math.max(2, Math.floor(n / 2) * 2);

const waitForEnterOrTime = (seconds) =>
  new Promise((resolve) => {
    const timers = [];
    let rl = null;
    const done = (how) => {
      timers.forEach(clearTimeout);
      if (rl) rl.close();
      resolve(how);
    };
    if (seconds) {
      timers.push(setTimeout(() => done("time"), seconds * 1000));
    }
    if (process.stdin.isTTY) {
      rl = readline.createInterface({ input: process.stdin });
      rl.once("line", () => done("enter"));
    }
  });

/**
 * Records the screen while the user demonstrates, then writes recording.mp4 and events.json.
 * @param {{dir: string, seconds?: number, display: number, region: {x: number, y: number, width: number, height: number} | null, fps: number, cursorLog: boolean, countdown: number}} options
 */
export const recordDesktop = async ({ dir, seconds, display, region, fps, cursorLog, countdown }) => {
  requireTools();
  const refusal = platformRefusal();
  if (refusal) {
    throw refusal;
  }
  if (!seconds && !process.stdin.isTTY) {
    throw new UsageError("give --seconds: there is no terminal here to press Enter in");
  }
  const python = cursorLog ? findPython() : null;
  const logger = cursorLog ? loggerProbe(python) : null;
  if (process.platform === "darwin" && logger?.screenCapture === false) {
    throw new Refusal("Refused: this terminal may not record the screen.", SCREEN_PERMISSION());
  }
  if (logger?.screenLocked) {
    throw new Refusal("Refused: the screen is locked.", ["A recording now would only show the lock screen. Unlock the Mac and run this again."]);
  }
  const screens = logger?.displays ?? [];
  const screen = screens[display] ?? null;
  if (logger?.position && screens.length > 0 && !screen) {
    throw new UsageError(`--display ${display} does not exist; this machine has ${screens.length} display(s), numbered from 0`);
  }
  const scale = process.platform === "darwin" && screen && screen.width > 0 && screen.pixelWidth > 0 ? screen.pixelWidth / screen.width : 1;
  const crop = region
    ? { x: Math.round(region.x * scale), y: Math.round(region.y * scale), width: even(region.width * scale), height: even(region.height * scale) }
    : null;

  const work = path.join(dir, "work");
  fs.mkdirSync(work, { recursive: true });
  const capture = path.join(work, "capture.mkv");
  const cursorFile = path.join(work, "cursor.ndjson");
  fs.rmSync(capture, { force: true });
  fs.rmSync(cursorFile, { force: true });

  if (cursorLog && !logger?.position) {
    console.error(`warning: no cursor log (${logger?.reason ?? "unknown reason"}). The video gets no cursor, no click zoom and no ripples.`);
  } else if (cursorLog && !logger.buttons) {
    console.error("warning: the cursor is logged without the mouse button, so there are no clicks to zoom on.");
  }
  for (let n = countdown; n > 0; n--) {
    console.error(`Recording starts in ${n}...`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  let loggerChild = null;
  if (cursorLog && logger?.position) {
    loggerChild = spawn(python.program, [...python.pre, "-I", LOGGER, "log", "--out", cursorFile, "--hz", "30", "--seconds", String((seconds ?? 3600) + 60)], {
      stdio: ["pipe", "ignore", "inherit"],
    });
  }
  const input = captureInput({ display, fps, crop });
  const filters = [...input.filters, "format=yuv420p"].join(",");
  const ffmpeg = spawn(
    "ffmpeg",
    ["-hide_banner", ...input.args, "-vf", filters, "-r", String(fps), "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-y", capture],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  let stderr = "";
  ffmpeg.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const exited = new Promise((resolve) => ffmpeg.on("exit", (code) => resolve(code)));
  console.error(seconds ? `Recording for ${seconds} seconds${process.stdin.isTTY ? " (or press Enter to stop)" : ""}.` : "Recording. Press Enter to stop.");
  const how = await Promise.race([waitForEnterOrTime(seconds), exited.then(() => "ffmpeg")]);
  if (how !== "ffmpeg") {
    ffmpeg.stdin.write("q");
    ffmpeg.stdin.end();
  }
  const kill = setTimeout(() => ffmpeg.kill(), 15_000);
  const code = await exited;
  clearTimeout(kill);
  if (loggerChild) {
    loggerChild.stdin.end();
    await new Promise((resolve) => loggerChild.on("exit", resolve));
  }
  const started = /Duration: [^,]*, start: ([\d.]+)/.exec(stderr);
  if (!fs.existsSync(capture) || fs.statSync(capture).size < 1000 || (code !== 0 && code !== 255)) {
    const reason = stderr.trim().split("\n").slice(-3).join(" ");
    throw new Refusal("Refused: the screen capture failed.", [
      reason || `ffmpeg exited with ${code}.`,
      ...(process.platform === "darwin" ? SCREEN_PERMISSION() : []),
    ]);
  }
  if (!started) {
    throw new Refusal("Refused: the capture has no start time, so the cursor cannot be lined up.", ["ffmpeg did not print the input start time."]);
  }
  const videoStart = Number(started[1]);

  const output = path.join(dir, "recording.mp4");
  await runFfmpeg([
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    capture,
    "-vf",
    `fps=${fps},format=yuv420p`,
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-movflags",
    "+faststart",
    output,
  ]);
  const info = probe(output);
  const { cursor, clicks, loggerInfo } = readCursorLog(cursorFile, {
    videoStart,
    origin: screen ? { x: screen.x, y: screen.y } : { x: 0, y: 0 },
    scale,
    crop,
    width: info.width,
    height: info.height,
  });
  const round = (n) => Math.round(n * 10) / 10;
  const events = {
    version: 1,
    source: "desktop",
    video: "recording.mp4",
    width: info.width,
    height: info.height,
    duration: Math.round(info.duration * 1000) / 1000,
    start: Math.min(0.1, info.duration / 4),
    end: Math.max(Math.min(0.1, info.duration / 4) + 0.1, Math.round((info.duration - 0.2) * 1000) / 1000),
    cursor,
    clicks,
    steps: clicks.map((c, index) => ({ index, action: "click", start: c.t, t: c.t, end: c.t, box: null, point: { x: round(c.x), y: round(c.y) } })),
    blur: [],
    capture: {
      platform: process.platform,
      grabber: input.grabber,
      display,
      scale,
      region: region ?? null,
      cursorLog: loggerInfo ? loggerInfo.backend : null,
      buttons: loggerInfo ? loggerInfo.buttons : false,
    },
    recordedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "events.json"), JSON.stringify(events, null, 2) + "\n");
  fs.rmSync(capture, { force: true });
  fs.rmSync(cursorFile, { force: true });
  return { events, output };
};

/**
 * Turns the logger's lines into cursor samples and clicks in recording seconds and pixels.
 * A click is the moment the button goes down; clicks outside the recorded area are dropped.
 */
export const readCursorLog = (file, { videoStart, origin, scale, crop, width, height }) => {
  if (!fs.existsSync(file)) {
    return { cursor: [], clicks: [], loggerInfo: null };
  }
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
  let loggerInfo = null;
  const cursor = [];
  const clicks = [];
  let wasDown = false;
  const round = (n) => Math.round(n * 10) / 10;
  for (const line of lines) {
    const value = JSON.parse(line);
    if (!Array.isArray(value)) {
      loggerInfo = value;
      continue;
    }
    const [wall, x, y, down] = value;
    const t = Math.round((wall - videoStart) * 1000) / 1000;
    const px = (x - origin.x) * scale - (crop ? crop.x : 0);
    const py = (y - origin.y) * scale - (crop ? crop.y : 0);
    if (t >= 0) {
      cursor.push({ t, x: round(px), y: round(py) });
      if (down && !wasDown && px >= 0 && py >= 0 && px <= width && py <= height) {
        clicks.push({ t, x: round(px), y: round(py) });
      }
    }
    wasDown = Boolean(down);
  }
  return { cursor, clicks, loggerInfo };
};
