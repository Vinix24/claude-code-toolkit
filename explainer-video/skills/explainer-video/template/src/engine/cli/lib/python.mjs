// Finds Python 3 and the local transcription backends, without a shell.

import { spawnSync } from "node:child_process";

const candidates = (explicit) => {
  if (explicit) return [[explicit]];
  if (process.env.EXPLAINER_VIDEO_PYTHON) return [[process.env.EXPLAINER_VIDEO_PYTHON]];
  return process.platform === "win32" ? [["py", "-3"], ["python"]] : [["python3"], ["python"]];
};

/** The first Python that answers, or null. `explicit` is a path from --python. */
export const findPython = (explicit) => {
  for (const [program, ...pre] of candidates(explicit)) {
    const result = spawnSync(program, [...pre, "--version"], { encoding: "utf8" });
    if (!result.error && result.status === 0) {
      return { program, pre, version: (result.stdout || result.stderr).trim() };
    }
  }
  return null;
};

/** Which Whisper packages this Python has: {mlx_whisper, faster_whisper, whisper}. */
export const backendsOf = (python) => {
  const code =
    "import importlib.util,json;print(json.dumps({m: importlib.util.find_spec(m) is not None for m in ['mlx_whisper','faster_whisper','whisper']}))";
  const result = spawnSync(python.program, [...python.pre, "-c", code], { encoding: "utf8" });
  return result.status === 0 ? JSON.parse(result.stdout) : {};
};

export const NO_BACKEND = [
  "Transcription runs on this computer; no audio is uploaded. Install one backend for the Python above:",
  "pip install mlx-whisper (Apple silicon), pip install faster-whisper or pip install openai-whisper.",
  "Another Python: pass --python <path> or set EXPLAINER_VIDEO_PYTHON.",
];
