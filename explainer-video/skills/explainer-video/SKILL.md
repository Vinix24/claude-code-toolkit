---
name: explainer-video
description: Turns a post, blog or idea into a short branded explainer video (30 to 60 seconds) with Remotion, in 4:5 for the LinkedIn feed and 9:16 for Reels, Shorts and TikTok. Asks for the user's logo, colours and website, installs Remotion into a project of their own, writes a storyboard, checks stills and renders an MP4, and can hand it to a LinkedIn post file. Also makes branded "how it works" demos from screen recordings: Claude clicks through a website itself and records it, or records a program on the user's computer while the user demonstrates it, then adds smooth zoom on clicks, its own cursor and step labels in 16:9, 4:5 and 9:16. Also cuts and joins recordings with brand captions (experimental). For clips out of a podcast or another existing video, use the video-clips skill of this plugin instead. Use when the user wants an explainer video or animation of a post or idea, a video version of a post, a short for LinkedIn, Reels or Shorts, a screen recording, product demo, walkthrough or how-it-works video of a website or program, or wants to update this video engine.
argument-hint: "[post file or idea]"
---

# Explainer video

You make a short branded animation from a post or an idea. The user's brand lives in one
file, `brand.json`. Every scene takes its colours, font and logo from it. You never invent
brand colours the user did not confirm.

The skill's own tool, used below as `$EV`, runs with Node 18 or newer on macOS, Windows and Linux:

```
node "${CLAUDE_SKILL_DIR}/scripts/explainer.mjs" <command>
```

Inside a project, use `npm run <script> -- <arguments>`. Never write shell scripts for this
skill: every step is a Node command (or Python for transcription), so it works on Windows too.

## 1. Find the project

Ask where the video project lives, or use the folder the user names. A folder with
`.explainer-video-version` is a project: reuse it and go to step 4 (step 8 for a screen recording). Run
`$EV update <project> --json` once; when `upToDate` is false, tell the user an engine update
is available (step 9) and go on.

No project yet: run `$EV doctor`. Node must be 18 or newer and npm must exist. If not, tell
the user how to install Node (the report has the command for their system) and stop.

## 2. Ask for the brand

Ask in one message:

1. **Logo**: the path to an SVG or PNG file. A version that reads on their background colour.
2. **Colours**: two to four hex colours: background, surface (cards), accent, text. Background
   and accent are required; surface and text are derived when left out. Mention that they may
   also give a muted text colour, a text colour for on top of the accent (`onAccent`), and a
   light "paper" variant for cards.
3. **Website**: to suggest or check the colours, the font and the logo.
4. **Font** (optional): a Google Font by name, or a font file.

With a website, run `$EV site <url>`. It returns the theme colour, CSS colour variables, the
most used colours (greys marked), fonts, Google Fonts and logo candidates. Propose a palette
from it, say where each colour came from, and let the user confirm or change it. Propose the
font only if it is a Google Font; otherwise ask for the font file or use a Google Font they
pick. If the user has no logo file, offer the logo candidates, and download one only after
the user says yes: `$EV logo --project <dir> --url <url>`. An ICO or JPEG is refused; ask for
an SVG or PNG then.

## 3. Set up the project (once)

**Licence first.** Show the user this line and ask whether they agree:

> Remotion is free for individuals, for-profit organisations with up to 3 employees,
> non-profits and evaluation. Larger companies need a Remotion Company License (remotion.pro).

Only after a yes:

```
$EV scaffold <project> --accept-remotion-license
```

This copies the template and runs `npm install` (Remotion and every @remotion package pinned
at 4.0.448) and downloads Remotion's headless Chrome. It refuses a folder that has files in
it. Never pass `--accept-remotion-license` without the user's yes; without the flag the
command prints the licence line and exits with code 3.

Then put the logo in place and write the brand:

```
$EV logo --project <project> --file <path-to-logo>
```

It prints the path for brand.json, such as `brand/logo.svg`. Write `<project>/brand.json`:

```json
{
  "name": "Example Studio",
  "logo": "brand/logo.svg",
  "colors": {
    "background": "#14213D",
    "surface": "#22335A",
    "accent": "#FCA311",
    "text": "#FFFFFF",
    "muted": "#CBD5E1",
    "onAccent": "#14213D"
  },
  "variants": { "light": { "background": "#F5F3EF", "text": "#14213D", "logo": "brand/logo-dark.svg" } },
  "font": { "source": "google", "family": "Inter" },
  "website": "https://example.com"
}
```

`variants`, `muted`, `onAccent`, `surface`, `text`, `website`, `captions` and `clips` are
optional. `captions` sets how captions look (the mark on the active word, colour, weight,
size, place, words per page) and `clips` what a clip shows; `src/engine/examples/` in the
project has complete examples and the `video-clips` skill lists every field. A local font: `"font": {"source": "local", "family": "Brand Sans", "files":
[{"path": "fonts/BrandSans.woff2", "weight": "100 900"}]}` with the file in `public/fonts/`.

Run `npm run check` in the project. It validates the brand, checks that the logo and font
exist, prints the resolved palette (derived colours marked) and contrast warnings. Show the
palette to the user and get their OK. A refusal names the field to fix.

## 4. Write the storyboard

Read the post or the idea. Find the hook, the one number that matters, a comparison, the
mechanism, what the viewer should do, and the closing line. Write in the language of the post
and set `lang`. Keep it conceptual: explain what something is, never how to exploit or misuse it.

Write `<project>/stories/<slug>.json`: four to six scenes, 30 to 60 seconds in total.

```json
{
  "title": "Video title, also used as video_title on hand-off",
  "label": "Short label in the corner (optional)",
  "lang": "en",
  "scenes": [ { "type": "title", "duration": 4.5, "title": "..." } ]
}
```

| Type | Fields (limits in characters) | Good length |
|---|---|---|
| `title` | `title` (70), `kicker` (40), `subtitle` (90) | 4 to 5 s |
| `number` | `value`, `decimals` (0 to 2), `prefix` (6), `suffix` (10), `label` (60), `title` (70) | 4 to 6 s |
| `bars` | `title` (70), `bars`: 2 to 4 of `{label (20), value}`, `unit` (6), `highlight` (index) | 6 to 7 s |
| `checklist` | `title` (60), `items`: 2 to 5 (64 each) | 1.5 s + 0.8 s per item, at least |
| `before-after` | `title` (60), `before` and `after`: `{label (24), points: 1 to 4 (50 each)}` | 6 to 9 s |
| `statement` | `text` (60), `sub` (90) | 4 to 6 s |
| `closing` | `text` (80), `url` (shown broken up, such as `github(.)com/owner/repo`) | 5 to 6 s |
| `custom` | `component`, `props` (see step 6) | as needed |

Every scene has `duration` (2.5 to 15 seconds) and may have `"variant": "light"` to show it
on the light paper variant (the brand needs `variants.light`). Start with `title`, end with
`closing`. Top level options: `fps` (30, or 60), `captionBand` (keep the caption band free;
on by default in 9:16).

Show the user the storyboard as a short table (scene, seconds, text) and adjust until they agree.
Then run `npm run check -- stories/<slug>.json`.

## 5. Stills, then the video

```
npm run stills -- stories/<slug>.json --format both
```

This renders one still per scene, at the moment the scene is fully built, into
`out/<slug>-4x5-stills/` and `out/<slug>-9x16-stills/`. **Open every still and look at it.**
Check: text fits and is not cut off, nothing runs outside the frame, numbers and names are
right, the logo is visible on its background, the URL is broken up, contrast is readable.
Fix the storyboard (shorter text, other scene type, longer duration) and render the stills
again until they pass. Add `--guides` to see the safe zone and the caption band. If you cannot
view images, say so and do not claim the check passed.

Then render:

```
npm run render -- stories/<slug>.json --format 4x5
```

`--format 9x16` or `both` for Reels and Shorts. The output is H.264 in an MP4, CRF 20, in
`out/<slug>-<format>.mp4`. Report the path, duration and size.

**Hand-off** (only when the user points to a post `.md`):

```
$EV handoff --video out/<slug>-4x5.mp4 --post <post.md> --title "<storyboard title>"
```

It copies the MP4 next to the post with the same name, sets `format: video` and `video_title`
in the frontmatter and leaves the post text as it was. It refuses to overwrite an existing
MP4 unless you add `--replace` after the user agreed.

## 6. A custom scene, when the story needs one

When none of the seven types can show the mechanism, write a custom scene in
`<project>/src/scenes/custom/<Name>.tsx` (never inside `src/engine/`, which updates replace):

```tsx
import React from "react";
import { z } from "zod";
import { Content, defineCustomScene, useLayout, useSceneClock, useTheme, ramp } from "../../engine";

const schema = z.object({ label: z.string().max(60) }).strict();

export const LabelScene = defineCustomScene(schema, ({ props }) => {
  const { palette } = useTheme();
  const { t } = useSceneClock();
  return <Content><div style={{ color: palette.accent, opacity: ramp(t, 0, 0.5) }}>{props.label}</div></Content>;
});
```

Register it in `src/scenes/custom/index.ts` (`export const customScenes = { LabelScene };`) and
use `{"type": "custom", "component": "LabelScene", "duration": 6, "props": {...}}`. Rules: colours
only from `useTheme().palette`, the font is inherited, the logo only through `<Logo>`, positions
from `useLayout()`, time from `useSceneClock()`. No hex colours, `rgb()`, colour names or font
names in the file. Run `npm run typecheck` and the stills again.

## 7. Recordings (experimental)

Cutting and joining recordings is **not yet run end-to-end on real recordings**. Say so to the
user before using it, and check every still and the result yourself.

1. `npm run recordings -- doctor`. ffmpeg and ffprobe must be on PATH. If missing, tell the user
   how to install them (macOS `brew install ffmpeg`, Windows `winget install --id Gyan.FFmpeg -e`,
   Linux `sudo apt install ffmpeg`). Never install system software yourself.
2. Make `recordings/<job>/` with the clips and a `job.json`:
   ```json
   {
     "title": { "title": "What I learned this week" },
     "closing": { "text": "The full write-up is on my site.", "url": "example.com/notes" },
     "clips": [{ "file": "IMG_0001.MOV" }, { "file": "IMG_0002.MOV", "cut": false }],
     "fps": 30,
     "language": "nl"
   }
   ```
   Optional: `captions` (default true), `maxWordsPerPage`, `fillers`, `cutOptions` (`pad` 0.12,
   `endPad` 0.30, `mergeGap` 0.15 seconds), `fit` (`cover` or `contain`), `titleSeconds`,
   `closingSeconds`. Use `"fps": 60` to keep 60 fps iPhone footage at 60.
3. `npm run recordings -- prepare recordings/<job>` normalises every clip to H.264, yuv420p, SDR,
   constant frame rate. HDR (HLG, Dolby Vision, PQ) is tone-mapped when ffmpeg has `zscale`;
   otherwise it is refused with the reason. Only add `--allow-hdr-without-tonemap` when the user
   accepts washed-out colours.
4. `npm run recordings -- transcribe recordings/<job>` transcribes locally (mlx-whisper on Apple
   silicon, otherwise faster-whisper or openai-whisper). Audio never goes to a cloud service. If no
   backend is installed, give the user the `pip install` line the command prints.
5. `npm run recordings -- edit recordings/<job>` drops fillers and silences, joins the clips, and
   writes `work/edit.json` with brand captions.
6. `npm run recordings -- stills recordings/<job> --format 9x16`, look at the stills, then
   `npm run recordings -- render recordings/<job> --format 9x16`.

Captions show at most 3 words per page in 9:16 and 5 words in 4:5, with the active word in an
accent box. Both are defaults that `maxWordsPerPage` overrides.

## 8. Screen recordings: how-it-works demos

Two ways to record, one way to finish. Built for macOS, Windows and Linux, **tested on macOS
only**; say so to a user on Windows or Linux.

- **A website, and you drive the browser.** You write `walkthroughs/<name>/steps.json`; the
  runner plays it in Chromium at a human pace and records it with Playwright.
- **A program on the user's computer, and the user drives.** You record the screen with ffmpeg
  while the user demonstrates; a small logger records the mouse at the same time.

Both write `recording.mp4` and `events.json` (steps, click points, the target boxes and the
cursor, in recording seconds and pixels) into the walkthrough folder. The render puts the
recording on a brand stage with smooth zoom on each click, the demo's own cursor with a click
ripple in the accent colour, numbered step labels, blur over private areas and the optional
title and closing cards, in 16:9 (YouTube, websites, slides), 4:5 and 9:16. In 4:5 and 9:16 the
window follows the zoom target or the cursor, so the action stays in view. Projects made with
1.0 get this after an engine update (step 9), which also adds Playwright to `package.json`.

The tool, from the project folder: `node src/engine/cli/screen.mjs <command>`, below as `$SCREEN`.

### 8.1 Check what works here

Run `$SCREEN doctor`. It reports ffmpeg, Playwright and its Chromium, Python for the cursor log,
and tries a 1-second screen capture (the file is deleted at once).

- **Web demos** need Playwright's Chromium. Tell the user what it downloads: Playwright's own
  Chromium build, about 150 to 250 MB, into Playwright's cache (macOS `~/Library/Caches/ms-playwright`,
  Windows `%LOCALAPPDATA%\ms-playwright`, Linux `~/.cache/ms-playwright`). Only after their OK,
  run `npx playwright install chromium` in the project.
- **Desktop demos** need ffmpeg on PATH (never install it yourself; give the user the command from
  the report) and, for the cursor, Python 3. On macOS the app that runs Claude Code needs the
  **Screen Recording** permission. If the doctor says it is missing, tell the user: System
  Settings > Privacy & Security > Screen & System Audio Recording, switch it on for that app
  (Terminal, iTerm2, Ghostty, Visual Studio Code, or the app tmux runs in), then quit and reopen
  that app. **Never change that setting yourself, and never try to work around it.** No
  Accessibility permission is needed: the cursor logger only reads the mouse position and the
  left button. If the doctor says the screen is locked, a recording would only show the lock
  screen. Windows: no permission is needed. Linux: X11 only; Wayland is refused with the reason.

### 8.2 A website: write steps.json

```json
{
  "url": "https://app.example.com/invoices",
  "viewport": { "width": 1920, "height": 1080 },
  "pace": "normal",
  "blur": [{ "selector": "#account-email" }, { "x": 1500, "y": 20, "width": 380, "height": 60 }],
  "steps": [
    { "action": "click", "target": { "role": "button", "name": "New invoice" }, "label": "Start a new invoice" },
    { "action": "click", "target": { "text": "Detailed" }, "label": "Choose a template" },
    { "action": "type", "target": { "selector": "#customer" }, "text": "Acme Ltd", "label": "Fill in the customer" },
    { "action": "hover", "target": { "role": "link", "name": "Preview" } },
    { "action": "scroll", "by": 600, "label": "Check the lines" },
    { "action": "wait", "seconds": 1 }
  ]
}
```

Actions: `goto` (`url`), `click`, `type` (`text`, optional `clear`), `hover`, `scroll` (`by`
pixels, or `to` a target), `wait` (`seconds`), `press` (`key`: Enter, Escape, Tab, Space, the
arrows, PageUp, PageDown, Home, End). A target is `{"role": "button", "name": "..."}`, `{"text":
"..."}` or `{"selector": "..."}`, with optional `exact` and `nth`. Every step may have a `label`
(at most 60 characters, the text on screen, in the user's language), `pause` (seconds after the
step) and `zoom` (`true`, `false` or a factor from 1.1 to 2.5; clicks and typing zoom by default).
`pace` is `calm`, `normal` or `brisk`. Look at the page first to pick targets; prefer roles and
visible text over long selectors.

**Safety, always:**

- The runner **never pays or buys**: a step that looks like a payment, a purchase, a checkout
  or a payment page is refused, also with `confirmedByUser`. Do not try to rephrase it past the check.
- It **never types passwords, codes, card numbers or other secrets**, and never submits a login
  form. Text that looks like a card number, IBAN, API key or token is refused.
- It **stops before a final action**: send, publish, post, delete, share, submit, subscribe,
  register and their Dutch forms, or any form submit that is not a search. Ask the user. Only
  after their explicit yes, add `"confirmedByUser": true` to that step. Prefer a walkthrough
  that stops before the final button.
- The rules run twice: on steps.json before the browser opens, and on the real element just
  before each click or Enter. A stop records and saves nothing.

**A logged-in site:** add `"login": {"url": "https://app.example.com/login", "check": {"role":
"button", "name": "Account"}}`. The first run opens a visible browser window with a persistent
profile in `.browser-profiles/<name>/` inside the project (it has its own `.gitignore`; never
commit it). Tell the user to log in there themselves; the run continues once `check` shows,
when they press Enter in the terminal, or when they close the window. Later runs reuse the
session; `--login` asks for a new login. You never fill in credentials.

**Privacy:** `blur` selectors are blurred in the page itself while recording, so that data never
reaches the recording. Rectangles (viewport pixels) are blurred in the render. Use a selector
for personal data that moves with the page (names, e-mail addresses, amounts).

Run `$SCREEN web walkthroughs/<name>` (add `--headed` to watch). A refusal names the step and the reason.

### 8.3 A desktop program: the user demonstrates

1. Ask what to show and which part of the screen. Tell the user that everything on that display
   (or region) is recorded, to close or hide private windows, mail and notifications first, and
   that the system cursor is left out and drawn again afterwards.
2. `$SCREEN desktop walkthroughs/<name> --seconds 60 --countdown 3`, optionally `--region
   x,y,width,height` (screen coordinates: points on a Mac, pixels on Windows and Linux) or
   `--display 1`. Without `--seconds` it stops when the user presses Enter in the terminal; from
   your own tool calls there is no terminal, so always give `--seconds`, or let the user run the
   command in their own terminal.
3. Without Python or on Wayland there is no cursor log: the video then has no cursor, no click
   zoom and no ripples, and the command says so.

### 8.4 demo.json, stills, render

`walkthroughs/<name>/demo.json` is optional:

```json
{
  "lang": "nl",
  "title": { "kicker": "Demo", "title": "Een factuur in drie stappen" },
  "closing": { "text": "Probeer het zelf.", "url": "example.com/invoices" },
  "labels": [{ "click": 0, "text": "Kies een sjabloon" }, { "at": 6.5, "text": "Vul de klant in", "until": 9 }],
  "zoom": { "enabled": true, "scale": 1.6 },
  "cursor": { "enabled": true, "size": 1 },
  "blur": [{ "x": 40, "y": 900, "width": 600, "height": 80, "from": 2, "to": 8 }],
  "trim": { "start": 1.2, "end": 24 },
  "fps": 30
}
```

Labels of a desktop recording hang on a click (`click`: its number in events.json, from 0; it
shows 0.6 seconds before that click and may set that click's `zoom`) or on a time (`at`, `until`,
recording seconds). Labels from steps.json need nothing here. A label runs until the next one.
Blur rectangles are in recording pixels. `labelNumbers: false` hides the step numbers.

Then:

```
$SCREEN stills walkthroughs/<name> --format all
```

One still per step, just after the action, plus the title and closing card and a
`contact-sheet.png` per format, in `out/<name>-<format>-stills/`. **Open them and look**: the
action is in view and readable, labels fit, nothing private is visible (add blur and render the
stills again), the cursor sits on the clicked element. Then:

```
$SCREEN render walkthroughs/<name> --format 16x9
```

`4x5`, `9x16`, a comma list or `all`. H.264 MP4s in `out/<name>-<format>.mp4`. Report paths,
durations and sizes. The hand-off of step 5 works for these videos too.

## 9. Update the engine

`$EV update <project>` shows what changes in `src/engine/`, which engine files the user edited
(those edits would be lost) and which pinned packages move. Show this to the user. Only after
they agree: `$EV update <project> --yes`. It replaces `src/engine/` and the pinned versions in
`package.json`, runs `npm install`, and never touches brand.json, stories, recordings, public,
`src/Root.tsx`, `src/scenes/custom/`, `src/examples/`, `clips/`, `walkthroughs/` or `.browser-profiles/`. Then run `npm run typecheck`.

## Scenes in the user's own compositions

Every scene renders on its own inside `<BrandProvider brand={brand}>`, placed with
`<PlaceScene from durationInFrames>`, next to `<SegmentPlayer>` and `<CaptionLayer>`.
`src/examples/SceneOverVideo.tsx` in the project is a working example and
`src/engine/README.md` lists the exports.

## Not in scope

Voice-over, music, posting to LinkedIn, editing the logo itself. In screen demos:
sound, payments and purchases, typing credentials, and Wayland desktops.
