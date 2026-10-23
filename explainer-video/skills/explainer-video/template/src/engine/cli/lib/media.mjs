// ffmpeg and ffprobe for the recordings workflow. Both come from PATH; this code never
// installs system software. Every clip is normalised before editing: H.264, yuv420p, SDR,
// constant frame rate, AAC audio. HDR (HLG or PQ, as iPhones record) is tone-mapped when
// the ffmpeg build has the zscale filter; otherwise the clip is refused with the reason.
//
// Experimental: not yet run end-to-end on real recordings.

import { spawn, spawnSync } from "node:child_process";
import { Refusal } from "./project.mjs";

export const INSTALL_FFMPEG = {
  darwin: "brew install ffmpeg",
  win32: "winget install --id Gyan.FFmpeg -e   (then open a new terminal)",
  linux: "sudo apt install ffmpeg   (or your distribution's package manager)",
};

export const installHint = () => INSTALL_FFMPEG[process.platform] ?? INSTALL_FFMPEG.linux;

/** Runs a program from PATH without a shell and returns its output. Null when it is missing. */
const run = (program, args) => {
  const result = spawnSync(program, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error && result.error.code === "ENOENT") {
    return null;
  }
  return result;
};

export const findTools = () => {
  const ffmpeg = run("ffmpeg", ["-hide_banner", "-version"]);
  const ffprobe = run("ffprobe", ["-hide_banner", "-version"]);
  const version = (r) => (r && r.status === 0 ? r.stdout.split("\n")[0].trim() : null);
  const filters = ffmpeg && ffmpeg.status === 0 ? run("ffmpeg", ["-hide_banner", "-filters"]) : null;
  const encoders = ffmpeg && ffmpeg.status === 0 ? run("ffmpeg", ["-hide_banner", "-encoders"]) : null;
  return {
    ffmpeg: version(ffmpeg),
    ffprobe: version(ffprobe),
    zscale: Boolean(filters && / zscale /.test(filters.stdout)),
    tonemap: Boolean(filters && / tonemap /.test(filters.stdout)),
    libx264: Boolean(encoders && / libx264 /.test(encoders.stdout)),
  };
};

export const requireTools = () => {
  const tools = findTools();
  const missing = [];
  if (!tools.ffmpeg) missing.push("ffmpeg");
  if (!tools.ffprobe) missing.push("ffprobe");
  if (missing.length > 0) {
    throw new Refusal(`Refused: ${missing.join(" and ")} not found on PATH.`, [
      `Install ffmpeg (it includes ffprobe): ${installHint()}`,
      "This tool does not install system software itself.",
    ]);
  }
  if (!tools.libx264) {
    throw new Refusal("Refused: this ffmpeg build has no libx264 encoder.", [
      `Install a full ffmpeg build: ${installHint()}`,
    ]);
  }
  return tools;
};

const HDR_TRANSFERS = new Map([
  ["arib-std-b67", "arib-std-b67"],
  ["smpte2084", "smpte2084"],
]);

const parseRate = (rate) => {
  if (!rate || rate === "0/0") return null;
  const [n, d] = rate.split("/").map(Number);
  return d ? n / d : n;
};

/** Probes a clip: video codec, size, frame rate, duration, colour transfer and whether it is HDR. */
export const probe = (file) => {
  const result = run("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]);
  if (!result || result.status !== 0) {
    throw new Refusal("Refused: ffprobe cannot read a clip.", [`${file}: ${(result?.stderr ?? "ffprobe missing").trim()}`]);
  }
  const data = JSON.parse(result.stdout);
  const video = (data.streams ?? []).find((s) => s.codec_type === "video");
  if (!video) {
    throw new Refusal("Refused: a clip has no video stream.", [file]);
  }
  const audio = (data.streams ?? []).find((s) => s.codec_type === "audio");
  const transfer = video.color_transfer ?? null;
  return {
    codec: video.codec_name,
    pixFmt: video.pix_fmt,
    width: video.width,
    height: video.height,
    fps: parseRate(video.avg_frame_rate) ?? parseRate(video.r_frame_rate),
    duration: Number(data.format?.duration ?? video.duration ?? 0),
    startTime: Number(video.start_time ?? data.format?.start_time ?? 0),
    transfer,
    primaries: video.color_primaries ?? null,
    hdr: transfer !== null && HDR_TRANSFERS.has(transfer),
    hasAudio: Boolean(audio),
  };
};

/**
 * The ffmpeg arguments that normalise one clip. HDR input is tone-mapped to BT.709 with
 * zscale; `allowUntonemapped` converts HDR without tone mapping (colours will look washed out).
 */
export const normaliseArgs = ({ input, output, info, fps, zscale, allowUntonemapped }) => {
  const even = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  let chain;
  if (info.hdr && zscale) {
    const tin = HDR_TRANSFERS.get(info.transfer);
    chain = [
      `zscale=tin=${tin}:min=2020_ncl:pin=2020:t=linear:npl=100`,
      "format=gbrpf32le",
      "zscale=p=709",
      "tonemap=tonemap=hable:desat=0",
      "zscale=t=709:m=709:r=tv",
      "format=yuv420p",
      even,
      `fps=${fps}`,
    ];
  } else if (info.hdr && !allowUntonemapped) {
    throw new Refusal("Refused: an HDR clip needs tone mapping, and this ffmpeg build cannot do it.", [
      `${input} is HDR (${info.transfer}). Without tone mapping its colours come out washed out.`,
      "Install an ffmpeg build with the zscale filter (libzimg), such as the Homebrew, winget (Gyan) or a static Linux build,",
      "or turn HDR off on the iPhone (Settings > Camera > Record Video > HDR Video), or pass --allow-hdr-without-tonemap to accept the washed-out colours.",
    ]);
  } else {
    chain = ["format=yuv420p", even, `fps=${fps}`];
  }
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-map", "0:v:0"];
  if (info.hasAudio) {
    args.push("-map", "0:a:0");
  }
  args.push(
    "-vf",
    chain.join(","),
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
    "-color_range",
    "tv",
  );
  if (info.hasAudio) {
    args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2");
  }
  args.push("-movflags", "+faststart", output);
  return args;
};

/** Runs ffmpeg and resolves when it is done; rejects with its error output. */
export const runFfmpeg = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.trim()}`))));
  });
