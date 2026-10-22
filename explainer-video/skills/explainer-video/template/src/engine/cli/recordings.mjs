#!/usr/bin/env node
// Cutting and joining recordings (experimental: not yet run end-to-end on real recordings).
//
//   node src/engine/cli/recordings.mjs doctor
//   node src/engine/cli/recordings.mjs prepare    recordings/<job> [--allow-hdr-without-tonemap]
//   node src/engine/cli/recordings.mjs transcribe recordings/<job> [--model turbo] [--language nl] [--python <path>]
//   node src/engine/cli/recordings.mjs edit       recordings/<job>
//   node src/engine/cli/recordings.mjs stills     recordings/<job> [--format 4x5|9x16|both] [--guides]
//   node src/engine/cli/recordings.mjs render     recordings/<job> [--format 4x5|9x16|both] [--out file.mp4]
//
// A job folder holds job.json and the clips it names. Everything this tool makes goes to
// <job>/work/. Audio is transcribed locally and never sent to a cloud service.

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
import { findTools, installHint, normaliseArgs, probe, requireTools, runFfmpeg } from "./lib/media.mjs";

const { FORMATS } = await importEngine("model", "formats.mjs");
const { parseJob, parseEdit } = await importEngine("model", "validate.mjs");
const { keepSegments, makeCut, fillersFor } = await importEngine("model", "cut.mjs");
const { wordsToCaptions } = await importEngine("model", "captions.mjs");

const EXPERIMENTAL = "Experimental: this workflow has not yet been run end-to-end on real recordings.";

const jobPaths = (jobArg) => {
  if (!jobArg) {
    throw new UsageError("name the job folder, for example recordings/my-video");
  }
  const dir = path.resolve(jobArg);
  const work = path.join(dir, "work");
  return {
    dir,
    name: path.basename(dir),
    jobFile: path.join(dir, "job.json"),
    work,
    publicDir: path.join(work, "public"),
    clipsDir: path.join(work, "public", "clips"),
    transcripts: path.join(work, "transcripts"),
    manifest: path.join(work, "clips.json"),
    editFile: path.join(work, "edit.json"),
  };
};

const loadJob = (paths) => {
  if (!fs.existsSync(paths.jobFile)) {
    throw new Refusal("Refused: there is no job.", [`${labelOf(paths.jobFile)} does not exist.`]);
  }
  try {
    return parseJob(readJson(paths.jobFile), labelOf(paths.jobFile));
  } catch (err) {
    throw asRefusal(err);
  }
};

const clipName = (index) => String(index + 1).padStart(2, "0");

const pythonCandidates = (explicit) => {
  if (explicit) return [[explicit]];
  if (process.env.EXPLAINER_VIDEO_PYTHON) return [[process.env.EXPLAINER_VIDEO_PYTHON]];
  return process.platform === "win32" ? [["py", "-3"], ["python"]] : [["python3"], ["python"]];
};

const findPython = (explicit) => {
  for (const [program, ...pre] of pythonCandidates(explicit)) {
    const result = spawnSync(program, [...pre, "--version"], { encoding: "utf8" });
    if (!result.error && result.status === 0) {
      return { program, pre, version: (result.stdout || result.stderr).trim() };
    }
  }
  return null;
};

const backendsOf = (python) => {
  const code =
    "import importlib.util,json;print(json.dumps({m: importlib.util.find_spec(m) is not None for m in ['mlx_whisper','faster_whisper','whisper']}))";
  const result = spawnSync(python.program, [...python.pre, "-c", code], { encoding: "utf8" });
  return result.status === 0 ? JSON.parse(result.stdout) : {};
};

const doctor = async () => {
  const tools = findTools();
  const python = findPython();
  const backends = python ? backendsOf(python) : {};
  console.log(EXPERIMENTAL);
  console.log(`ffmpeg     ${tools.ffmpeg ?? `missing; install with: ${installHint()}`}`);
  console.log(`ffprobe    ${tools.ffprobe ?? "missing (comes with ffmpeg)"}`);
  console.log(`libx264    ${tools.libx264 ? "yes" : "no"}`);
  console.log(`zscale     ${tools.zscale ? "yes (HDR clips are tone-mapped)" : "no (HDR clips are refused unless --allow-hdr-without-tonemap)"}`);
  console.log(`python     ${python ? python.version : "missing (only needed for transcription)"}`);
  if (python) {
    const appleSilicon = process.platform === "darwin" && process.arch === "arm64";
    console.log(`mlx-whisper     ${backends.mlx_whisper ? "installed" : appleSilicon ? "not installed (pip install mlx-whisper)" : "n/a (Apple silicon only)"}`);
    console.log(`faster-whisper  ${backends.faster_whisper ? "installed" : "not installed (pip install faster-whisper)"}`);
    console.log(`openai-whisper  ${backends.whisper ? "installed" : "not installed (pip install openai-whisper)"}`);
  }
  if (!tools.ffmpeg || !tools.ffprobe) {
    process.exitCode = 1;
  }
};

const prepare = async ({ positionals, options }) => {
  const paths = jobPaths(positionals[0]);
  const job = loadJob(paths);
  const tools = requireTools();
  fs.mkdirSync(paths.clipsDir, { recursive: true });
  const previous = readJson(paths.manifest) ?? { clips: [] };
  const clips = [];
  for (const [i, clip] of job.clips.entries()) {
    const input = path.join(paths.dir, ...clip.file.split(/[\\/]/));
    if (!fs.existsSync(input)) {
      throw new Refusal("Refused: a clip named in job.json is missing.", [`clips[${i}].file: ${labelOf(input)} does not exist.`]);
    }
    const output = path.join(paths.clipsDir, `${clipName(i)}.mp4`);
    const stat = fs.statSync(input);
    const before = previous.clips.find((c) => c.output === `clips/${clipName(i)}.mp4`);
    const fresh =
      before &&
      fs.existsSync(output) &&
      before.input === clip.file &&
      before.inputSize === stat.size &&
      before.inputMtimeMs === stat.mtimeMs &&
      before.fps === job.fps;
    if (fresh) {
      clips.push(before);
      console.log(`${clip.file}: already normalised`);
      continue;
    }
    const info = probe(input);
    const args = normaliseArgs({
      input,
      output,
      info,
      fps: job.fps,
      zscale: tools.zscale && tools.tonemap,
      allowUntonemapped: Boolean(options["allow-hdr-without-tonemap"]),
    });
    if (info.hdr && !(tools.zscale && tools.tonemap)) {
      console.error(`warning: ${clip.file} is HDR and is converted WITHOUT tone mapping; colours will look washed out.`);
    }
    console.log(`${clip.file}: ${info.codec} ${info.width}x${info.height} ${info.fps?.toFixed(2)} fps${info.hdr ? ` HDR (${info.transfer})` : ""} -> H.264 SDR ${job.fps} fps`);
    await runFfmpeg(args);
    const result = probe(output);
    clips.push({
      input: clip.file,
      inputSize: stat.size,
      inputMtimeMs: stat.mtimeMs,
      output: `clips/${clipName(i)}.mp4`,
      fps: job.fps,
      hdr: info.hdr,
      toneMapped: info.hdr && tools.zscale && tools.tonemap,
      width: result.width,
      height: result.height,
      duration: result.duration,
    });
  }
  fs.writeFileSync(paths.manifest, JSON.stringify({ clips }, null, 2));
  console.log(`Normalised ${clips.length} clip(s) into ${labelOf(paths.clipsDir)}`);
};

const transcribe = async ({ positionals, options }) => {
  const paths = jobPaths(positionals[0]);
  const job = loadJob(paths);
  const manifest = readJson(paths.manifest);
  if (!manifest) {
    throw new Refusal("Refused: the clips are not prepared yet.", ["Run `recordings prepare` first."]);
  }
  const python = findPython(options.python);
  if (!python) {
    throw new Refusal("Refused: Python 3 was not found.", [
      "Transcription runs locally with Python. Install Python 3 and one backend: pip install mlx-whisper (Apple silicon) or pip install faster-whisper.",
    ]);
  }
  fs.mkdirSync(paths.transcripts, { recursive: true });
  const script = path.join(ROOT, "src", "engine", "cli", "transcribe.py");
  for (const [i, clip] of manifest.clips.entries()) {
    const input = path.join(paths.publicDir, ...clip.output.split("/"));
    const output = path.join(paths.transcripts, `${clipName(i)}.json`);
    const args = [...python.pre, script, input, output, "--model", options.model ?? "turbo"];
    const language = options.language ?? job.language;
    if (language) {
      args.push("--language", language.split("-")[0]);
    }
    console.log(`${clip.input}: transcribing locally`);
    const result = spawnSync(python.program, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
    if (result.status === 3) {
      throw new Refusal("Refused: no local transcription backend is installed.", [
        "pip install mlx-whisper (Apple silicon), or pip install faster-whisper, or pip install openai-whisper",
      ]);
    }
    if (result.status !== 0) {
      throw new Refusal("Refused: transcription failed.", [`${clip.input}: see the message above.`]);
    }
    console.log(`  ${result.stdout.trim()}`);
  }
};

const edit = async ({ positionals }) => {
  const paths = jobPaths(positionals[0]);
  const job = loadJob(paths);
  const manifest = readJson(paths.manifest);
  if (!manifest || manifest.clips.length !== job.clips.length) {
    throw new Refusal("Refused: the clips are not prepared for this job.json.", ["Run `recordings prepare` first."]);
  }
  const clips = [];
  const captions = [];
  let offsetMs = Math.round(job.titleSeconds * 1000);
  for (const [i, clip] of manifest.clips.entries()) {
    const transcript = readJson(path.join(paths.transcripts, `${clipName(i)}.json`));
    const words = transcript?.words ?? [];
    const language = job.language ?? transcript?.language ?? undefined;
    const cutResult = keepSegments(words, {
      ...job.cutOptions,
      fillers: job.fillers ?? fillersFor(language),
      sourceDuration: clip.duration,
    });
    const wanted = job.clips[i].cut && words.length > 0;
    const segments = wanted ? cutResult.segments : [{ start: 0, end: clip.duration }];
    const cut = makeCut(segments);
    clips.push({ src: clip.output, duration: clip.duration, segments });
    if (job.captions && words.length > 0) {
      captions.push(...wordsToCaptions(cutResult.kept, cut, offsetMs));
    }
    console.log(
      `${clip.input}: ${segments.length} segment(s), ${cut.duration.toFixed(1)} s of ${clip.duration.toFixed(1)} s` +
        (wanted ? `, ${cutResult.dropped.length} filler word(s) dropped` : words.length === 0 ? ", no transcript: kept whole" : ", kept whole"),
    );
    offsetMs += Math.round(cut.duration * 1000);
  }
  const editData = parseEdit(
    {
      fps: job.fps,
      fit: job.fit,
      title: job.title,
      titleSeconds: job.titleSeconds,
      closing: job.closing,
      closingSeconds: job.closingSeconds,
      maxWordsPerPage: job.maxWordsPerPage,
      clips,
      captions: captions.map((c, i) => ({ ...c, text: i === 0 ? c.text.trimStart() : ` ${c.text.trimStart()}` })),
    },
    labelOf(paths.editFile),
  );
  fs.writeFileSync(paths.editFile, JSON.stringify(editData, null, 2));
  console.log(`Wrote ${labelOf(paths.editFile)}: ${captions.length} caption word(s)`);
};

const stagePublic = (paths) => {
  const source = path.join(ROOT, "public");
  if (fs.existsSync(source)) {
    fs.cpSync(source, paths.publicDir, { recursive: true });
  }
};

const withRecording = async (positionals, options, work) => {
  const paths = jobPaths(positionals[0]);
  const editData = readJson(paths.editFile);
  if (!editData) {
    throw new Refusal("Refused: there is no edit yet.", ["Run `recordings edit` first."]);
  }
  const brand = await loadBrand(path.resolve(options.brand ?? path.join(ROOT, "brand.json")));
  stagePublic(paths);
  const serveUrl = await bundleProject({ publicDir: paths.publicDir });
  const browser = await openRenderBrowser();
  try {
    return await work({ paths, serveUrl, browser, inputProps: { brand, edit: editData, safeZoneGuide: Boolean(options.guides) } });
  } finally {
    await browser.close({ silent: true });
  }
};

const formatsFrom = (value = "9x16") => {
  if (value === "both") return Object.keys(FORMATS);
  if (!(value in FORMATS)) throw new UsageError(`--format is 4x5, 9x16 or both, not "${value}"`);
  return [value];
};

const stills = async ({ positionals, options }) => {
  const formats = formatsFrom(options.format);
  await withRecording(positionals, options, async ({ paths, serveUrl, browser, inputProps }) => {
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `recording-${format}`, inputProps, browser });
      const fps = composition.fps;
      const title = Math.round(inputProps.edit.titleSeconds * fps);
      const closing = Math.round(inputProps.edit.closingSeconds * fps);
      const body = composition.durationInFrames - title - closing;
      const frames = [
        ["title", Math.max(0, title - Math.round(0.5 * fps))],
        ["recording-25", title + Math.round(body * 0.25)],
        ["recording-50", title + Math.round(body * 0.5)],
        ["recording-75", title + Math.round(body * 0.75)],
        ["closing", composition.durationInFrames - 1],
      ];
      const dir = path.join(ROOT, "out", `${paths.name}-${format}-stills`);
      for (const [label, frame] of frames) {
        const file = path.join(dir, `${label}.png`);
        await renderFrame({ serveUrl, composition, inputProps, browser, frame, output: file });
        console.log(file);
      }
    }
  });
};

const render = async ({ positionals, options }) => {
  const formats = formatsFrom(options.format);
  if (options.out && formats.length > 1) {
    throw new UsageError("--out names one file; render one format at a time when you use it");
  }
  await withRecording(positionals, options, async ({ paths, serveUrl, browser, inputProps }) => {
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `recording-${format}`, inputProps, browser });
      const output = options.out ? path.resolve(options.out) : path.join(ROOT, "out", `${paths.name}-${format}.mp4`);
      await renderVideo({ serveUrl, composition, inputProps, browser, outputLocation: output, label: format });
      console.log(`${output}  (${composition.width}x${composition.height}, ${composition.fps} fps, ${(composition.durationInFrames / composition.fps).toFixed(1)} s, ${megabytes(output)} MB)`);
    }
  });
};

const COMMANDS = { doctor, prepare, transcribe, edit, stills, render };

try {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || !(command in COMMANDS)) {
    throw new UsageError(`${command ? `unknown command "${command}". ` : ""}Commands: ${Object.keys(COMMANDS).join(", ")}`);
  }
  if (command !== "doctor") {
    console.error(EXPERIMENTAL);
  }
  await COMMANDS[command](parseArgs(rest, ["allow-hdr-without-tonemap", "guides"]));
} catch (err) {
  reportFailure(err);
}
