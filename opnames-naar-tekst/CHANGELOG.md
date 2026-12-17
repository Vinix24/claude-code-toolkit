# Changelog

## 1.0.0

First version.

- Transcribes every video and recording in a folder with faster-whisper, on your own computer.
- Runs on Windows and macOS from one script. `uv` fetches Python and the packages, no separate ffmpeg needed.
- Lists the recordings and their total length first, and waits for approval.
- Skips what is already done, continues after a broken file and never leaves a half transcript.
- Uses the graphics chip on a Mac with an Apple chip and falls back to the processor.
- Claude asks before it reads any transcript.
- `PLAK-PROMPT.md` does the same without the plugin.
