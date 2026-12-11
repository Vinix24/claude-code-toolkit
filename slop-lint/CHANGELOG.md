# Changelog

## 1.1.0 (2026-12-10)

- Installable as a Python package: `pip install "slop-lint @ git+https://github.com/Vinix24/claude-code-toolkit@<sha>#subdirectory=slop-lint"`.
  Module `slop_lint`, console script `slop-lint`. No runtime dependencies. The script stays
  where it was, so the hook, the skill and existing callers keep working.
- New public function `toets_tekst(tekst, lagen)`: lints a text in memory, without a file.
  `toets_bestand` now uses it, so there is one implementation. No change to the CLI, the
  hook or the skill.
- `toets_tekst(tekst, strikt=True)` for a hard gate: built-in layers only, markers ignored. Combined with `markdown=True` or `email=True` it raises a
  `ValueError`, because those filters leave text out.
  CRLF and CR are normalised to LF. A `.docx` without `python-docx` fails loudly (exit code 2).

## 1.0.0 (2026-10-20)

First public version.

- Deterministic linter for Dutch prose in three layers: a closed word list, comma
  structure and rhetorical frames. 25 rules, measured on a corpus of over 300,000 words.
- PostToolUse hook on Write and Edit: lints the file Claude just wrote and hands the
  findings back as context. Never blocks.
- Skill `slop-check` for on-demand checks. The skill folder is self-contained, so it can
  also be used without the rest of the plugin.
- Configuration in `.claude/slop-lint.json` (project) and `~/.claude/slop-lint.json`
  (user): switch rules off, add your own, set the scope, the word floor and a density
  threshold.
