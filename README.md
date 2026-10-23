# claude-code-toolkit

Small, composable, local-first tools for [Claude Code](https://claude.com/claude-code). Each lives in its own folder, is independently usable, and ships with its own README. No telemetry, nothing leaves your machine.

## Tools

| Tool | What it does |
|------|--------------|
| [`timekeeper/`](timekeeper/) | Measure *active* work time per session (prompt-to-stop, idle excluded), plus token usage and API-equivalent cost per working directory. Two hooks + one reporting script. |
| [`context-rotation/`](context-rotation/) | Measures how full a Claude Code session's context is, warns before it degrades, and carries a checked handover into a fresh session after /clear. |
| [`slop-lint/`](slop-lint/) | Deterministic linter for AI tics in Dutch prose. Lints every text file Claude writes and hands the findings back; a skill runs the same check on demand, also in Claude Desktop. |
| [`context-meter/`](context-meter/) | One line above the prompt that shows how full the context is, in the bands of the context-rotation guard: green, yellow and red. |
| [`explainer-video/`](explainer-video/) | A skill that turns a post or idea into a short branded explainer video with Remotion, in 4:5 for LinkedIn and 9:16 for Reels and Shorts, and turns screen recordings of websites and desktop programs into branded how-it-works demos with zoom on clicks, its own cursor and step labels. It asks for your logo, colours and website and installs Remotion into a project of your own after you accept Remotion's licence. |

More tools land here over time. Each folder is self-contained: read its README, run its installer.

## Philosophy

- **Local-first.** Tools read and write under `~/.claude/` and your local transcripts. Nothing is sent anywhere.
- **Composable.** Each tool does one thing and is usable on its own.
- **Honest numbers.** Where a tool reports cost, it labels it as the API-equivalent (list rates), not your subscription bill.

## Install

Per tool. For example:

```bash
git clone https://github.com/Vinix24/claude-code-toolkit
cd claude-code-toolkit/timekeeper
./install.sh
```

## License

MIT. See [`LICENSE`](LICENSE).
