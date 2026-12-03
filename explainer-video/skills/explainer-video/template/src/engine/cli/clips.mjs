#!/usr/bin/env node
// Clips: a fragment of a podcast, interview or talk with brand captions, a name line and a
// credit line, in 9:16, 4:5 and 16:9. The clip says what was said: nothing is rewritten.
//
//   node src/engine/cli/clips.mjs doctor
//   node src/engine/cli/clips.mjs transcript <video> [--language nl] [--model turbo] [--terms "Name, Term"]
//   node src/engine/cli/clips.mjs make       clips/<name> [--format 9x16,16x9] [--brand brand.json]
//   node src/engine/cli/clips.mjs prepare | transcribe | faces | shots | words | edit   clips/<name>
//   node src/engine/cli/clips.mjs stills     clips/<name> [--format 9x16|4x5|16x9|all] [--brand brand.json] [--no-guides]
//   node src/engine/cli/clips.mjs render     clips/<name> [--format 9x16|4x5|16x9|all] [--brand brand.json] [--out file.mp4]
//
// A clip folder holds clip.json. Everything this tool makes goes to <clip>/work/ and out/.
// Audio is transcribed on this computer and faces are found on this computer; nothing is
// uploaded. `make` runs prepare, transcribe, faces, shots, edit, stills and render in order.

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
  reportFailure,
  selectWithProps,
} from "./lib/project.mjs";
import { findTools, installHint, normaliseArgs, probe, requireTools, runFfmpeg } from "./lib/media.mjs";
import { NO_BACKEND, backendsOf, findPython } from "./lib/python.mjs";

const { parseClip } = await importEngine("model", "validate.mjs");
const { buildClip, applyCorrections, joinSplitWords, CLIP_FORMAT_NAMES, DEFAULT_CLIP_FORMATS } = await importEngine("model", "clip.mjs");
const { resolvePalettes } = await importEngine("model", "palette.mjs");
const { RENDER_PRESET } = await importEngine("model", "presets.mjs");

const STEPS = ["prepare", "transcribe", "faces", "shots", "edit", "stills", "render"];
/** Seconds kept before and after the clip in the working copy, so trimming a little needs no new copy. */
const PAD = 1;
const FACE_STEP = 0.25;
const ENGINE_CLI = path.join(ROOT, "src", "engine", "cli");

const USAGE = `Usage:
  node src/engine/cli/clips.mjs doctor
  node src/engine/cli/clips.mjs transcript <video> [--language nl] [--model turbo] [--terms "Name, Term"]
  node src/engine/cli/clips.mjs make       clips/<name> [--format 9x16,16x9] [--brand brand.json]
  node src/engine/cli/clips.mjs prepare | transcribe | faces | shots | words | edit   clips/<name>
  node src/engine/cli/clips.mjs stills     clips/<name> [--format 9x16|4x5|16x9|all] [--brand brand.json] [--no-guides]
  node src/engine/cli/clips.mjs render     clips/<name> [--format 9x16|4x5|16x9|all] [--brand brand.json] [--out file.mp4]`;

const clipPaths = (arg) => {
  if (!arg) {
    throw new UsageError("name the clip folder, for example clips/my-clip");
  }
  const dir = path.resolve(arg);
  const work = path.join(dir, "work");
  return {
    dir,
    name: path.basename(dir),
    configFile: path.join(dir, "clip.json"),
    work,
    publicDir: path.join(work, "public"),
    video: path.join(work, "public", "clips", "clip.mp4"),
    window: path.join(work, "window.json"),
    transcript: path.join(work, "transcript.json"),
    faces: path.join(work, "faces.json"),
    shots: path.join(work, "shots.json"),
    edit: path.join(work, "edit.json"),
  };
};

const loadConfig = (paths) => {
  if (!fs.existsSync(paths.configFile)) {
    throw new Refusal("Refused: there is no clip.", [`${labelOf(paths.configFile)} does not exist. It needs at least {"source": "<path of the video>"}.`]);
  }
  try {
    return parseClip(readJson(paths.configFile), labelOf(paths.configFile));
  } catch (err) {
    throw asRefusal(err);
  }
};

const sourceOf = (config) => (path.isAbsolute(config.source) ? config.source : path.resolve(ROOT, config.source));

const need = (file, step) => {
  if (!fs.existsSync(file)) {
    throw new Refusal(`Refused: ${labelOf(file)} is missing.`, [`Run \`clips ${step}\` first, or \`clips make\` for every step.`]);
  }
};

const requirePython = (explicit) => {
  const python = findPython(explicit);
  if (!python) {
    throw new Refusal("Refused: Python 3 was not found.", ["Transcription runs locally with Python 3.", ...NO_BACKEND.slice(1)]);
  }
  return python;
};

const runTranscribe = ({ python, input, output, model, language, terms }) => {
  const args = [...python.pre, path.join(ENGINE_CLI, "transcribe.py"), input, output, "--model", model ?? "turbo"];
  if (language) args.push("--language", language.split("-")[0]);
  if (terms?.length) args.push("--prompt", `${terms.join(", ")}.`);
  const result = spawnSync(python.program, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
  if (result.status === 3) {
    throw new Refusal("Refused: no local transcription backend is installed.", [`Python: ${python.version}`, ...NO_BACKEND]);
  }
  if (result.status !== 0) {
    throw new Refusal("Refused: the transcription failed.", ["See the message above."]);
  }
  return JSON.parse(result.stdout.trim().split("\n").pop());
};

const canFindFaces = () => process.platform === "darwin" && !spawnSync("swift", ["--version"], { encoding: "utf8" }).error;

const doctor = async () => {
  const tools = findTools();
  const python = findPython();
  const backends = python ? backendsOf(python) : {};
  console.log(`ffmpeg          ${tools.ffmpeg ?? `missing; install with: ${installHint()}`}`);
  console.log(`ffprobe         ${tools.ffprobe ?? "missing (comes with ffmpeg)"}`);
  console.log(`libx264         ${tools.libx264 ? "yes" : "no"}`);
  console.log(`python          ${python ? python.version : "missing (needed for transcription)"}`);
  if (python) {
    const appleSilicon = process.platform === "darwin" && process.arch === "arm64";
    console.log(`mlx-whisper     ${backends.mlx_whisper ? "installed" : appleSilicon ? "not installed (pip install mlx-whisper)" : "n/a (Apple silicon only)"}`);
    console.log(`faster-whisper  ${backends.faster_whisper ? "installed" : "not installed (pip install faster-whisper)"}`);
    console.log(`openai-whisper  ${backends.whisper ? "installed" : "not installed (pip install openai-whisper)"}`);
  }
  console.log(
    `face detection  ${canFindFaces() ? "yes (Apple Vision, on this Mac)" : "no: it uses Apple's Vision framework and needs macOS with Swift. Without it the crop is centred; aim it with `focus` in clip.json"}`,
  );
  const ready = tools.ffmpeg && tools.ffprobe && python && Object.values(backends).some(Boolean);
  if (!ready) process.exitCode = 1;
};

const stamp = (t) => {
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, "0")}`;
};

/** Transcribes a whole video and writes sentences with their times, to pick clips from. */
const transcript = async ({ positionals, options }) => {
  const input = positionals[0] ? path.resolve(positionals[0]) : null;
  if (!input || !fs.existsSync(input)) {
    throw new UsageError("name the video to transcribe, for example: clips transcript ~/Movies/episode.mp4");
  }
  requireTools();
  const python = requirePython(options.python);
  const dir = path.join(ROOT, "clips", "_transcripts");
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(input, path.extname(input)).replace(/[^\w.-]+/g, "-");
  const jsonFile = path.join(dir, `${base}.json`);
  const terms = options.terms ? String(options.terms).split(",").map((t) => t.trim()).filter(Boolean) : [];
  const summary = runTranscribe({ python, input, output: jsonFile, model: options.model, language: options.language, terms });
  const words = readJson(jsonFile).words;
  const lines = [];
  let current = [];
  for (const w of words) {
    current.push(w);
    if (/[.?!]$/.test(w.word) || current.length >= 40) {
      lines.push(current);
      current = [];
    }
  }
  if (current.length) lines.push(current);
  const text = lines.map((l) => `[${stamp(l[0].start)} - ${stamp(l[l.length - 1].end)}]  (${l[0].start.toFixed(2)} to ${l[l.length - 1].end.toFixed(2)})  ${l.map((w) => w.word).join(" ")}`).join("\n");
  const textFile = path.join(dir, `${base}.txt`);
  fs.writeFileSync(textFile, `${text}\n`);
  console.log(`${summary.words} words (${summary.backend}, ${summary.model}, ${summary.language ?? "language unknown"})`);
  console.log(labelOf(textFile));
};

const prepare = async ({ positionals }) => {
  const paths = clipPaths(positionals[0]);
  const config = loadConfig(paths);
  const tools = requireTools();
  const source = sourceOf(config);
  if (!fs.existsSync(source)) {
    throw new Refusal("Refused: the source video does not exist.", [`${labelOf(paths.configFile)} > source: ${source}`]);
  }
  const info = probe(source);
  if (!info.hasAudio) {
    throw new Refusal("Refused: the source video has no sound.", ["A clip is captioned from its sound."]);
  }
  const start = config.start ?? 0;
  const end = Math.min(config.end ?? info.duration, info.duration);
  if (start >= info.duration) {
    throw new Refusal("Refused: the clip starts after the end of the video.", [`start is ${start}, the video is ${info.duration.toFixed(1)} seconds.`]);
  }
  const from = Math.max(0, start - PAD);
  const to = Math.min(info.duration, end + PAD);
  const fps = Math.min(60, Math.max(12, Math.round(info.fps ?? 30)));
  const whole = from < 0.01 && to > info.duration - 0.01;
  const plain = info.codec === "h264" && info.pixFmt === "yuv420p" && !info.hdr && Math.abs((info.fps ?? 0) - fps) < 0.05;
  const stat = fs.statSync(source);
  const wanted = { source, sourceSize: stat.size, sourceMtimeMs: stat.mtimeMs, from, to, fps, copied: whole && plain, sourceDuration: info.duration };
  const before = readJson(paths.window);
  const same = before && fs.existsSync(paths.video) && ["source", "sourceSize", "sourceMtimeMs", "from", "to"].every((k) => before[k] === wanted[k]);
  if (same) {
    console.log(`${path.basename(source)}: working copy is up to date (${from.toFixed(2)} to ${to.toFixed(2)} s)`);
    return;
  }
  if (before) {
    // Another stretch of the source: the transcript, the faces and the shots no longer fit.
    for (const file of [paths.transcript, paths.faces, paths.shots, paths.edit]) fs.rmSync(file, { force: true });
    console.log("The clip covers another stretch of the source than before: transcript, faces and shots are made again, and word numbers in clip.json > words may have moved.");
  }
  fs.mkdirSync(path.dirname(paths.video), { recursive: true });
  if (wanted.copied) {
    await runFfmpeg(["-hide_banner", "-loglevel", "error", "-y", "-i", source, "-map", "0:v:0", "-map", "0:a:0", "-c", "copy", "-movflags", "+faststart", paths.video]);
  } else {
    const args = normaliseArgs({ input: source, output: paths.video, info, fps, zscale: tools.zscale && tools.tonemap, allowUntonemapped: false });
    const at = args.indexOf("-i");
    args.splice(at, 0, "-ss", String(from), "-t", String(to - from));
    await runFfmpeg(args);
  }
  const made = probe(paths.video);
  fs.writeFileSync(paths.window, JSON.stringify({ ...wanted, width: made.width, height: made.height }, null, 2));
  console.log(`${path.basename(source)}: ${info.width}x${info.height}, ${info.fps?.toFixed(2)} fps, ${info.duration.toFixed(1)} s -> working copy ${from.toFixed(2)} to ${to.toFixed(2)} s at ${fps} fps${wanted.copied ? " (copied as is)" : " (re-encoded to H.264 SDR)"}`);
};

const loadWindow = (paths) => {
  need(paths.video, "prepare");
  return readJson(paths.window);
};

const transcribe = async ({ positionals, options }) => {
  const paths = clipPaths(positionals[0]);
  const config = loadConfig(paths);
  loadWindow(paths);
  if (fs.existsSync(paths.transcript) && !options.again) {
    console.log("transcript exists (pass --again to make it again; word numbers may then move)");
    return;
  }
  const python = requirePython(options.python);
  const summary = runTranscribe({
    python,
    input: paths.video,
    output: paths.transcript,
    model: options.model ?? config.model,
    language: options.language ?? config.language,
    terms: config.terms,
  });
  console.log(`${summary.words} words (${summary.backend}, ${summary.model}, ${summary.language ?? "language unknown"})`);
};

const faces = async ({ positionals, options }) => {
  const paths = clipPaths(positionals[0]);
  loadWindow(paths);
  if (fs.existsSync(paths.faces) && !options.again) {
    console.log("faces exist (pass --again to find them again)");
    return;
  }
  if (!canFindFaces()) {
    console.log("No face detection here: it uses Apple's Vision framework and needs macOS with Swift. The crop is centred; aim it with `focus` in clip.json.");
    return;
  }
  const result = spawnSync("swift", [path.join(ENGINE_CLI, "faces.swift"), paths.video, paths.faces, String(FACE_STEP)], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Refusal("Refused: face detection failed.", [(result.stderr || "").trim().split("\n").pop() ?? ""]);
  }
  console.log(result.stdout.trim());
};

/** Camera changes in the working copy: the time of the first frame of each new shot. */
const shots = async ({ positionals }) => {
  const paths = clipPaths(positionals[0]);
  const config = loadConfig(paths);
  loadWindow(paths);
  const result = spawnSync("ffmpeg", ["-hide_banner", "-i", paths.video, "-vf", `select='gt(scene,${config.sceneThreshold})',showinfo`, "-an", "-f", "null", "-"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Refusal("Refused: ffmpeg could not look for camera changes.", [(result.stderr || "").trim().split("\n").pop() ?? ""]);
  }
  const cuts = [...result.stderr.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1]));
  fs.writeFileSync(paths.shots, JSON.stringify({ cuts }, null, 1));
  console.log(`${cuts.length} camera changes`);
};

/** Transcript words, face samples and camera cuts, moved from the working copy to source seconds. */
const loadMaterial = (paths, { shots: withShots = true } = {}) => {
  const window = loadWindow(paths);
  need(paths.transcript, "transcribe");
  if (withShots) need(paths.shots, "shots");
  const transcriptData = readJson(paths.transcript);
  const shift = (t) => Math.round((t + window.from) * 1000) / 1000;
  const faceData = readJson(paths.faces);
  return {
    window,
    language: transcriptData.language ?? undefined,
    words: joinSplitWords(transcriptData.words).map((w) => ({ word: w.word, start: shift(w.start), end: shift(w.end) })),
    faces: faceData ? faceData.samples.map((f) => ({ t: shift(f.t), x: f.x, y: f.y })) : null,
    cameraCuts: withShots ? readJson(paths.shots).cuts.map(shift) : [],
  };
};

/** Prints the transcript with a number per word: the numbers that clip.json > words uses. */
const words = async ({ positionals }) => {
  const paths = clipPaths(positionals[0]);
  loadConfig(paths);
  const { words: all } = loadMaterial(paths, { shots: false });
  const lines = [];
  for (let i = 0; i < all.length; i += 8) {
    lines.push(all.slice(i, i + 8).map((w, j) => `${i + j}:${w.word}@${w.start.toFixed(2)}`).join("  "));
  }
  console.log(lines.join("\n"));
  console.log(`\n${all.length} words; times are seconds in the source video.`);
};

const edit = async ({ positionals }) => {
  const paths = clipPaths(positionals[0]);
  const config = loadConfig(paths);
  const { window, language, words: all, faces: samples, cameraCuts } = loadMaterial(paths);
  let data;
  try {
    applyCorrections(all, config.words);
    data = buildClip({
      config,
      words: all,
      faces: samples,
      cameraCuts,
      clip: { src: "clips/clip.mp4", width: window.width, height: window.height, fps: window.fps, offset: window.from, sourceDuration: window.sourceDuration },
      lang: config.language ?? language,
    });
  } catch (err) {
    throw new Refusal("Refused: clip.json does not fit the video.", [`${labelOf(paths.configFile)} > ${err.message}`]);
  }
  fs.writeFileSync(paths.edit, JSON.stringify(data, null, 1));
  const inView = data.shots.filter((s) => s.speaker).reduce((sum, s) => sum + s.toMs - s.fromMs, 0);
  console.log(
    `${(data.durationMs / 1000).toFixed(1)} s, ${data.shots.length} shots, ${data.captions.length} words${samples ? `, speaker in view ${Math.round((inView / data.durationMs) * 100)}% of the time` : ", no face data (centred crop)"}`,
  );
  if (config.name && !data.name) {
    console.log("The name line is not shown: no shot of at least 2 seconds has the speaker in view.");
  }
  console.log(data.captions.map((c) => c.text).join(""));
};

const formatsFrom = (option, brand) => {
  if (option === undefined) return brand.clips?.formats ?? DEFAULT_CLIP_FORMATS;
  if (option === "all") return CLIP_FORMAT_NAMES;
  const formats = String(option).split(",").map((f) => f.trim());
  const wrong = formats.filter((f) => !CLIP_FORMAT_NAMES.includes(f));
  if (wrong.length) throw new UsageError(`unknown format: ${wrong.join(", ")}. Formats: ${CLIP_FORMAT_NAMES.join(", ")} or all`);
  return formats;
};

const withClip = async (positionals, options, work) => {
  const paths = clipPaths(positionals[0]);
  need(paths.edit, "edit");
  const projectPublic = path.join(ROOT, "public");
  const brand = await loadBrand(path.resolve(options.brand ?? path.join(ROOT, "brand.json")), projectPublic);
  // The render's public folder: the project's own (logo, fonts) plus the working copy of the video.
  if (fs.existsSync(projectPublic)) fs.cpSync(projectPublic, paths.publicDir, { recursive: true });
  const serveUrl = await bundleProject({ publicDir: paths.publicDir, entryPoint: path.join(ROOT, "src", "engine", "clip", "entry.tsx") });
  const browser = await openRenderBrowser();
  try {
    return await work({ paths, brand, serveUrl, browser, clip: readJson(paths.edit), formats: formatsFrom(options.format, brand) });
  } finally {
    await browser.close({ silent: true });
  }
};

/** A grid of the stills, on the brand background. */
const contactSheet = (files, output, background, format) => {
  const dir = fs.mkdtempSync(path.join(path.dirname(output), ".sheet-"));
  try {
    files.forEach((file, i) => fs.copyFileSync(file, path.join(dir, `${String(i).padStart(3, "0")}.png`)));
    const columns = Math.min(format === "16x9" ? 3 : 5, files.length);
    const rows = Math.ceil(files.length / columns);
    const width = format === "16x9" ? 640 : 360;
    const result = spawnSync(
      "ffmpeg",
      ["-hide_banner", "-loglevel", "error", "-y", "-framerate", "1", "-i", path.join(dir, "%03d.png"), "-vf", `scale=${width}:-2:flags=lanczos,tile=${columns}x${rows}:padding=16:margin=24:color=0x${background.slice(1)}`, "-frames:v", "1", "-update", "1", output],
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
  await withClip(positionals, options, async ({ paths, brand, serveUrl, browser, clip, formats }) => {
    const background = resolvePalettes(brand).default.background;
    for (const format of formats) {
      const inputProps = { brand, clip, guides: !options["no-guides"] };
      const composition = await selectWithProps({ serveUrl, id: `clip-${format}`, inputProps, browser });
      const last = composition.durationInFrames - 1;
      const at = (ms) => Math.min(last, Math.round((ms / 1000) * composition.fps));
      const frames = clip.shots.map((s) => at((s.fromMs + s.toMs) / 2));
      if (clip.name) frames.push(at((clip.name.fromMs + clip.name.toMs) / 2));
      if (last > at(clip.durationMs)) frames.push(last);
      const unique = [...new Set(frames)].sort((a, b) => a - b);
      const dir = options.out ? path.resolve(options.out, formats.length > 1 ? format : "") : path.join(ROOT, "out", `${paths.name}-${format}-stills`);
      fs.rmSync(dir, { recursive: true, force: true });
      const files = [];
      for (const [i, frame] of unique.entries()) {
        const file = path.join(dir, `${String(i + 1).padStart(2, "0")}-f${frame}.png`);
        await renderFrame({ serveUrl, composition, inputProps, browser, frame, output: file });
        files.push(file);
      }
      console.log(`${format}: ${files.length} stills, ${labelOf(contactSheet(files, path.join(dir, "contact-sheet.png"), background, format))}`);
    }
  });
};

const render = async ({ positionals, options }) => {
  const { renderMedia } = await import("@remotion/renderer");
  await withClip(positionals, options, async ({ paths, brand, serveUrl, browser, clip, formats }) => {
    if (options.out && formats.length > 1) {
      throw new UsageError("--out names one file; give one --format with it");
    }
    for (const format of formats) {
      const inputProps = { brand, clip, guides: false };
      const composition = await selectWithProps({ serveUrl, id: `clip-${format}`, inputProps, browser });
      const output = options.out ? path.resolve(options.out) : path.join(ROOT, "out", `${paths.name}-${format}.mp4`);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      let lastStep = -1;
      await renderMedia({
        serveUrl,
        composition,
        inputProps,
        puppeteerInstance: browser,
        outputLocation: output,
        overwrite: true,
        logLevel: "error",
        timeoutInMilliseconds: 120000,
        ...RENDER_PRESET,
        colorSpace: "bt709",
        audioCodec: "aac",
        onProgress: ({ progress }) => {
          const step = Math.floor(progress * 4);
          if (step !== lastStep) {
            lastStep = step;
            process.stderr.write(`${format}: ${Math.round(progress * 100)}%\n`);
          }
        },
      });
      const made = probe(output);
      console.log(
        `${labelOf(output)}  (${composition.width}x${composition.height}, ${composition.fps} fps, ${(composition.durationInFrames / composition.fps).toFixed(1)} s, ${megabytes(output)} MB, ${made.hasAudio ? "with sound" : "WITHOUT sound"})`,
      );
    }
  });
};

const ACTIONS = { prepare, transcribe, faces, shots, edit, stills, render };

const make = async (input) => {
  for (const step of STEPS) {
    console.error(`== ${step}`);
    await ACTIONS[step](input);
  }
};

try {
  const { positionals, options } = parseArgs(process.argv.slice(2), ["again", "no-guides", "help"]);
  const [command, ...rest] = positionals;
  const input = { positionals: rest, options };
  if (!command || options.help) {
    console.log(USAGE);
  } else if (command === "doctor") {
    await doctor();
  } else if (command === "transcript") {
    await transcript(input);
  } else if (command === "words") {
    await words(input);
  } else if (command === "make") {
    await make(input);
  } else if (ACTIONS[command]) {
    await ACTIONS[command](input);
  } else {
    throw new UsageError(`unknown command "${command}".\n${USAGE}`);
  }
} catch (err) {
  reportFailure(err);
}
