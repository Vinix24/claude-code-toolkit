#!/usr/bin/env python3
"""Local transcription with word timestamps, for the recordings workflow.

The audio never leaves this machine: the model runs locally. The backend library
downloads the model weights once from Hugging Face; no audio is uploaded.

Backends, in order of preference:
  - mlx-whisper on Apple silicon (pip install mlx-whisper)
  - faster-whisper anywhere (pip install faster-whisper)
  - openai-whisper anywhere (pip install openai-whisper)

Usage:
  python3 transcribe.py INPUT OUTPUT.json [--model turbo] [--language nl] [--prompt "Names, terms"] [--backend mlx|faster|openai]

--prompt gives the model names and terms to spell right, such as product or company names.

Writes {"backend", "model", "language", "words": [{"word", "start", "end"}]}.
Exit codes: 0 done, 1 failed, 3 no backend installed.

The recordings workflow is experimental; the clips workflow uses the same script.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import platform
import sys

MLX_REPOS = {
    "turbo": "mlx-community/whisper-large-v3-turbo",
    "large-v3-turbo": "mlx-community/whisper-large-v3-turbo",
    "large-v3": "mlx-community/whisper-large-v3-mlx",
    "medium": "mlx-community/whisper-medium-mlx",
    "small": "mlx-community/whisper-small-mlx",
    "base": "mlx-community/whisper-base-mlx",
}

MODULES = {"mlx": "mlx_whisper", "faster": "faster_whisper", "openai": "whisper"}
PACKAGES = {"mlx": "mlx-whisper", "faster": "faster-whisper", "openai": "openai-whisper"}


def apple_silicon() -> bool:
    return sys.platform == "darwin" and platform.machine() == "arm64"


def preferred_order() -> list[str]:
    return ["mlx", "faster", "openai"] if apple_silicon() else ["faster", "openai"]


def installed(backend: str) -> bool:
    return importlib.util.find_spec(MODULES[backend]) is not None


def words_from_segments(segments) -> list[dict]:
    words = []
    for segment in segments:
        for w in segment.get("words", []) or []:
            text = str(w.get("word", "")).strip()
            if text:
                words.append({"word": text, "start": float(w["start"]), "end": float(w["end"])})
    return words


def run_mlx(path: str, model: str, language: str | None, prompt: str | None):
    import mlx_whisper

    repo = model if "/" in model else MLX_REPOS.get(model, f"mlx-community/whisper-{model}")
    result = mlx_whisper.transcribe(path, path_or_hf_repo=repo, word_timestamps=True, language=language, initial_prompt=prompt)
    return words_from_segments(result.get("segments", [])), result.get("language"), repo


def run_faster(path: str, model: str, language: str | None, prompt: str | None):
    from faster_whisper import WhisperModel

    engine = WhisperModel(model, device="auto", compute_type="auto")
    segments, info = engine.transcribe(path, word_timestamps=True, language=language, initial_prompt=prompt)
    words = []
    for segment in segments:
        for w in segment.words or []:
            text = str(w.word).strip()
            if text:
                words.append({"word": text, "start": float(w.start), "end": float(w.end)})
    return words, info.language, model


def run_openai(path: str, model: str, language: str | None, prompt: str | None):
    import whisper

    engine = whisper.load_model(model)
    result = engine.transcribe(path, word_timestamps=True, language=language, initial_prompt=prompt)
    return words_from_segments(result.get("segments", [])), result.get("language"), model


RUNNERS = {"mlx": run_mlx, "faster": run_faster, "openai": run_openai}


def main() -> int:
    parser = argparse.ArgumentParser(description="Local transcription with word timestamps.")
    parser.add_argument("input")
    parser.add_argument("output")
    parser.add_argument("--model", default="turbo")
    parser.add_argument("--language", default=None)
    parser.add_argument("--prompt", default=None)
    parser.add_argument("--backend", choices=sorted(RUNNERS), default=None)
    args = parser.parse_args()

    order = [args.backend] if args.backend else preferred_order()
    available = [b for b in order if installed(b)]
    if not available:
        wanted = " or ".join(f"pip install {PACKAGES[b]}" for b in order)
        print(f"No local transcription backend is installed. Install one: {wanted}", file=sys.stderr)
        return 3

    backend = available[0]
    try:
        words, language, model = RUNNERS[backend](args.input, args.model, args.language, args.prompt)
    except Exception as exc:  # the backend's own error, reported as is
        print(f"{backend} failed on {args.input}: {exc}", file=sys.stderr)
        return 1

    with open(args.output, "w", encoding="utf-8") as handle:
        json.dump({"backend": backend, "model": model, "language": language, "words": words}, handle, ensure_ascii=False)
    print(json.dumps({"backend": backend, "model": model, "language": language, "words": len(words)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
