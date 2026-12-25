# explainer-video

Claude Code skills that make short videos in your own brand with [Remotion](https://www.remotion.dev). `explainer-video` turns a post or an idea into an explainer of 30 to 60 seconds, in 4:5 for the LinkedIn feed and 9:16 for Reels, Shorts and TikTok. `video-clips` cuts fragments out of a podcast, an interview or any other video and captions them, with the active word marked, in 9:16, 4:5 and 16:9. The plugin also makes "how it works" demos from screen recordings: Claude clicks through a website itself, or records a program while you demonstrate it, and the engine adds smooth zoom on clicks, its own cursor and step labels in your brand, in 16:9, 4:5 and 9:16.

**Remotion licence.** The skill installs Remotion into a project of yours with npm. Remotion is free for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation. Larger companies need a Remotion Company License from [remotion.pro](https://remotion.pro). The skill shows this before it installs anything and only goes on when you agree. This repository holds no Remotion code: npm fetches it. Terms: [Remotion LICENSE.md](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).

## Install

From the public marketplace, inside Claude Code:

```
/plugin marketplace add Vinix24/claude-code-toolkit
/plugin install explainer-video@claude-code-toolkit
```

The same from a terminal: `claude plugin marketplace add Vinix24/claude-code-toolkit`, then `claude plugin install explainer-video@claude-code-toolkit`. A plugin installed from the terminal loads in the next session, or after `/reload-plugins` in an open one.

Then ask for a video ("make an explainer video of this post", "cut three clips from this podcast") or start a skill yourself:

```
/explainer-video:explainer-video path/to/post.md
/explainer-video:video-clips path/to/episode.mp4
```

## From install to a first clip

1. Install the plugin (above) and ask: "make a clip from `~/Movies/episode.mp4`, from 12:34 to 13:20".
2. The skill asks for your logo, colours, website and font, shows the Remotion licence line and, after your yes, sets up a project folder with `npm install`.
3. It writes `brand.json` and `clips/<name>/clip.json`, transcribes on your own computer and shows you the words it corrected.
4. It renders stills, looks at them, and renders `out/<name>-9x16.mp4` and `out/<name>-16x9.mp4`.

The same by hand, inside the project (ffmpeg on your PATH, and Python 3 with `pip install mlx-whisper` on Apple silicon or `pip install faster-whisper` elsewhere):

```
node src/engine/cli/clips.mjs doctor                      # what works on this computer
cp src/engine/examples/brand.example.json brand.json      # then set your own logo, colours and font
mkdir -p clips/first && cp src/engine/examples/clip.example.json clips/first/clip.json   # then set source, start and end
node src/engine/cli/clips.mjs make clips/first            # prepare, transcribe, faces, shots, edit, stills, render
```

You need Node.js 18 or newer with npm. The skill sets up the project and runs `npm install` for Remotion itself. For the recordings part you also need ffmpeg, and Python with a Whisper package for transcription (see "Recordings").

Built for macOS, Windows and Linux. Tested on macOS.

## What the skill asks you

1. **Your logo**, as a file path to an SVG or PNG. If you have none at hand, it can take the logo from your website, but only after you say yes.
2. **Your colours**, two to four of them: background, surface (cards), accent and text. Background and accent are required; the others are derived when you leave them out. You may add a muted text colour, a text colour for on top of the accent, and a light "paper" variant for cards.
3. **Your website.** The skill reads its theme colour, the colours in its CSS, its fonts and its logo candidates, and proposes a palette. You confirm the final palette before anything is rendered.
4. **Your font**, optionally: a Google Font by name, or a font file of your own. A system font stack is always behind it.

Everything brand-related goes into one file, `brand.json`, checked with a zod schema. Without a logo or colours the render is refused with a message that says what is missing.

## One file for your brand

`brand.json` holds the logo, the colours, the font and how captions look. Only `name`, `logo`, `colors.background`, `colors.accent` and `font` are required.

| Field | What it sets | Default |
|---|---|---|
| `logo` | SVG or PNG in `public/` | required |
| `colors` | `background`, `accent`, and optionally `surface`, `text`, `muted`, `onAccent` | the optional ones are derived |
| `font` | `{"source": "google", "family": "Inter"}`, or a file of your own: `{"source": "local", "family": "Brand Sans", "files": [{"path": "fonts/BrandSans.woff2", "weight": "100 900"}]}` | required |
| `captions.highlight.style` | The mark on the word being spoken: `box` (filled box behind it), `color` (the word in a colour), `underline` or `none` | `box` |
| `captions.highlight.color`, `textColor`, `radius`, `thickness` | Colour of the mark, text on a box, corner radius of the box, thickness of the underline | accent, `onAccent`, 12, 8 |
| `captions.color` | Colour of the other caption words and of the name line. Set a light colour when your brand's text is dark: captions lie over video | the text colour |
| `captions.weight`, `uppercase` | Font weight (100 to 900) and capitals | 800, `false` |
| `captions.scale` | Caption size as a factor, 0.5 to 1.6 | 1 |
| `captions.position`, `offsetY` | `bottom`, `middle` or `top`, and a shift in pixels (down is positive) | `bottom`, 0 |
| `captions.maxWordsPerPage` | Words shown at a time | 3 words in 9:16, 5 words in 4:5, 7 in 16:9 |
| `clips.formats` | Which clip formats `render` makes | `["9x16", "16x9"]` |
| `clips.nameLine`, `creditLine` | The speaker's name and the "from ..." line on a clip | both `true` |
| `clips.lineScale` | Size of the name and credit lines as a factor, 0.6 to 2 | 1 |
| `clips.endCard`, `endCardSeconds` | A quiet card with your logo, a line and your website after a clip | `false`, 2.5 |

`scale`, `position`, `offsetY` and `maxWordsPerPage` take one value or a value per format: `{"9x16": 3, "16x9": 6}`. An unknown field or a wrong value is refused with the field's name. Complete examples are in `src/engine/examples/` of a project: a neutral `brand.example.json`, `brand.local-font.example.json` (a font file, an underline, an end card) and `clip.example.json`.

## What it installs

When you agree to the Remotion licence, the skill copies a project template into a folder you choose and runs `npm install`. That installs `remotion` and every `@remotion/*` package pinned to exactly 4.0.448, React 19.2.3, zod 4.3.6, TypeScript 5.9.3 and Playwright 1.63.0 (the npm package only; its Chromium comes later and only for web demos, see "Screen recordings"), and downloads the Chrome Headless Shell that Remotion renders with. Nothing is installed globally. The project also pins `yauzl` to 3.4.0 through npm `overrides`: with the version Remotion pulls in, the Chrome download stalls on Node 26.

The project has two kinds of files:

| Yours | The engine's |
|---|---|
| `brand.json`, `stories/`, `recordings/`, `walkthroughs/`, `.browser-profiles/`, `public/`, `src/Root.tsx`, `src/scenes/custom/`, `src/examples/` | `src/engine/` |

`src/engine/` is replaced as a whole when you update. Your files are never touched.

## How a video is made

1. **Storyboard.** The skill writes `stories/<name>.json` from your post: four to six scenes, 30 to 60 seconds in total. Each scene is one of seven types: title card with logo, big number, bar comparison, checklist, before and after, statement, and closing card with logo and a broken-up URL such as `github(.)com/owner/repo`. When the story needs something else, the skill writes a custom scene, which also takes its colours, font and logo from the brand only.
2. **Check.** `npm run check` validates the brand and the storyboard and reports contrast problems.
3. **Stills.** One still per scene, in the chosen formats. Claude looks at every still before the video is rendered.
4. **Render.** H.264 in an MP4, CRF 20, at 30 fps (60 fps is supported).
5. **Hand-off**, optional. Point to a post `.md` and the MP4 is copied next to it with the same name, with `format: video` and `video_title` set in its frontmatter. The post text is not changed. This is the layout [linkedin-publisher](https://github.com/Vinix24/linkedin-publisher) reads.

The first frame shows the title card complete, because LinkedIn may use it as the thumbnail.

## Formats and safe zones

| Format | Size | Safe area | Centre | Caption band | Caption words per page |
|---|---|---|---|---|---|
| 4:5, LinkedIn feed | 1080 × 1350 | x 60 to 1020, y 60 to 1210 | x 540 | y 1030 to 1170 | 5 words |
| 9:16, Reels, Shorts, TikTok | 1080 × 1920 | x 65 to 940, y 269 to 1248 | x 502 | y 1050 to 1200 | 3 words |

The 9:16 safe area is where Instagram, YouTube and TikTok draw nothing; its centre is x 502, not 540. The 4:5 area is a 60 px margin with 140 px kept free at the bottom for the player controls. That bottom figure is an assumption, not a measurement. In 9:16 the scenes keep the caption band free by default; in 4:5 they do not. A storyboard can switch this with `captionBand`. Both word counts can be changed per composition.

## Using the scenes in your own compositions

Every scene works on its own, for example over a recording:

```tsx
<BrandProvider brand={brand}>
  <SegmentPlayer segments={segments} />
  <PlaceScene from={90} durationInFrames={150}>
    <ChecklistScene title="Three checks" items={["One", "Two", "Three"]} variant="light" background />
  </PlaceScene>
  <CaptionLayer captions={captions} />
</BrandProvider>
```

`src/examples/SceneOverVideo.tsx` in the project shows this as a working composition. `src/engine/README.md` lists everything the engine exports.

## Recordings (experimental)

The skill can also cut and join recordings: it drops filler words and silences, joins several clips in order, puts the brand title card at the start and the closing card at the end, and adds brand captions with the active word highlighted. **This part is not yet run end-to-end on real recordings.** Treat it as a first version.

- Every clip is first normalised with ffmpeg to H.264, yuv420p, SDR, at a constant frame rate. iPhone clips are usually HEVC and often HDR (HLG or Dolby Vision); HDR is tone-mapped when your ffmpeg has the `zscale` filter. Without it, an HDR clip is refused with the reason, unless you accept washed-out colours with `--allow-hdr-without-tonemap`.
- Transcription runs on your own machine: mlx-whisper on Apple silicon, otherwise faster-whisper or openai-whisper. Audio is never sent to a cloud service. The Whisper package downloads its model once.
- ffmpeg and ffprobe come from your PATH. The skill tells you how to install them (`brew install ffmpeg`, `winget install --id Gyan.FFmpeg -e`, `sudo apt install ffmpeg`) and never installs system software itself.

## Clips

From a long video to captioned fragments. **Tested on macOS only.**

- **Finding moments.** `clips transcript <video>` transcribes the whole video on your computer and writes every sentence with its start and end. Claude proposes clips from it; you choose.
- **clip.json** per clip: the source, `start` and `end` in seconds, optional `cut` (stretches removed inside the clip), `name`, `otherName` (the other person, shown when they come into view), `credit`, `speaker` (`left`, `right` or `any`: the side of their own camera picture the speaker sits on, which tells two cameras apart), `terms` (names Whisper should spell right) and `words` (corrections by word number).
- **The clip says what was said.** Corrections fix misheard words. Nothing is rewritten or reordered. The other person's "yes" can be left out of the captions; it stays audible.
- **The crop.** Where the format is narrower than the source, the picture is cropped on the face in view, once per camera shot, without movement inside a shot. Camera changes are found with ffmpeg. Faces are found with Apple's Vision framework, on your Mac. **On Windows and Linux there is no face detection**: the crop is centred and `focus` in clip.json aims it by hand.
- **The lines.** The name line slides in in the first shot of at least two seconds in which the speaker is in view, so nobody else gets their name, and slides out again. `otherName` does the same for the other person. The credit line stays.
- **Stills first.** One still per camera shot with the safe zone drawn in, and a contact sheet, before anything is rendered.
- Output: H.264 MP4 at the frame rate of the source (rounded), with the sound of the source.

Limits: with one mixed video the picture shows whoever the editor cut to, often the listener. A 16:9 source in 9:16 is enlarged about two times, so 1080p looks soft. A cut inside a clip shows as a small jump unless it lands on a camera change. No music, B-roll, zooms or automatic scoring of "viral" moments. A clip from someone else's show needs their OK before you publish it.

## Screen recordings

How-it-works demos, from a recording to a branded video. **Built for macOS, Windows and Linux; tested on macOS only.**

**What Claude does itself: websites.** Claude writes `walkthroughs/<name>/steps.json` (start address, window size, and steps such as click, type, hover, scroll, wait and press, each with an optional label like "Choose a template"). A runner plays it in Chromium with [Playwright](https://playwright.dev) 1.63.0 at a human pace (curved mouse moves, a moment of aiming before each click, typing key by key), records the page and writes `events.json`: per step the time, the box of the target element and the click point, plus the cursor path. A short green flash before the first page ties the log to the video; the flash is cut off.

**What you do: desktop programs, and logging in.**

- *Desktop.* You demonstrate a program; Claude records the screen with ffmpeg (macOS avfoundation, Windows ddagrab or gdigrab, Linux x11grab), without the system cursor, for a set number of seconds or until you press Enter, optionally one region or one display. In parallel a small Python logger reads the mouse position and the left button about 30 times a second. It uses the standard library only and needs no Accessibility permission (macOS CoreGraphics, Windows user32, Linux python-xlib or xdotool). Without Python, or on Wayland, there is no cursor log and the video has no cursor and no click zoom.
- *Logging in.* The runner never fills in credentials. When a walkthrough needs a logged-in session, it opens a visible browser window with a persistent profile in `.browser-profiles/<name>/` in your project and you log in yourself. That folder has its own `.gitignore`; never commit it.

**The render.** The recording sits on a rounded stage on your brand background. The camera eases in to about 1.5x to 1.8x around each click target shortly before the click, holds, and eases out; clicks close together pan at zoom instead. Each format has its own default (1.5x in 16:9, 1.7x in 4:5, 1.8x in 9:16), and you can change it or turn it off per step. The cursor is drawn again from the log, smoothed and eased, with a click ripple in the accent colour. Step labels are numbered brand chips inside the safe zone. In 4:5 and 9:16 the stage is square and its window follows the zoom target or the cursor, so the action stays in view. Optional title and closing cards use the explainer's scenes. 30 or 60 fps. Commands: `node src/engine/cli/screen.mjs doctor | web | desktop | stills | render`.

**Safety rules of the web runner.**

- It refuses steps that pay or buy: payment, purchase, checkout and order buttons, and addresses of payment pages. No setting changes that.
- It never types passwords, one-time codes, card numbers or other secrets, and never submits a login form. Text that looks like a card number, IBAN, API key or token is refused.
- It stops before a final action (send, publish, post, delete, share, submit, subscribe, register, and the Dutch forms, or any form submit that is not a search) unless the steps file marks that step `"confirmedByUser": true`. Claude only adds that after you said yes.
- The rules run on the steps file before the browser opens and again on the real element right before every click or Enter. A stop saves nothing.

**Privacy.** A `blur` list in steps.json takes CSS selectors, which are blurred in the page itself while recording, so that data never reaches the video file, and rectangles. `demo.json` adds rectangles in recording pixels, optionally for a time range. Recordings and logs stay in your project; check the stills for personal data before you render or share.

**What it installs or needs.**

| For | What | Where |
|---|---|---|
| Web demos | `playwright` 1.63.0 (npm, pinned in `package.json`) and its Chromium build, about 150 to 250 MB, with `npx playwright install chromium` after you agree | Playwright's cache: `~/Library/Caches/ms-playwright`, `%LOCALAPPDATA%\ms-playwright` or `~/.cache/ms-playwright` |
| Desktop demos | ffmpeg and ffprobe on your PATH; the skill never installs them (`brew install ffmpeg`, `winget install --id Gyan.FFmpeg -e`, `sudo apt install ffmpeg`) | system |
| Cursor log | Python 3; on Linux python-xlib or xdotool | system |

**Permissions per system.**

| System | Needed | What happens without it |
|---|---|---|
| macOS | Screen Recording for the app that runs Claude Code: System Settings > Privacy & Security > Screen & System Audio Recording, then quit and reopen that app. No Accessibility permission. | `doctor` and `desktop` say which permission is missing and where to grant it. The skill never changes it. A locked screen is reported too. |
| Windows | None for ddagrab or gdigrab. | |
| Linux | An X11 session. | Wayland is refused with the reason. |

Measured on a Mac (macOS 27.0.1, Apple silicon): the cursor logger read position and left button from a process without Accessibility and without Screen Recording permission.

## Where data goes

This plugin is an exception to the toolkit's local-first rule in a few named places. Your posts, storyboards, recordings and renders stay on your machine.

- `npm install` downloads the packages from the npm registry, and Remotion downloads its Chrome Headless Shell from Google's storage once per project.
- A Google Font in `brand.json` is loaded from Google Fonts while rendering. A local font file is not.
- The website check fetches the page and its stylesheets from the address you give, and a logo only after you agree.
- Transcription runs locally; the Whisper package downloads its model once from Hugging Face. No audio is uploaded. Face detection for clips runs locally too.
- Web demos: `npx playwright install chromium` downloads Chromium from Playwright's servers once. A walkthrough visits the website in its steps file like any browser does, so that site sees the visit and what the steps type. A login session stays in `.browser-profiles/` in your project.
- Desktop demos record your screen locally; nothing is uploaded.

## Updating

`node <skill>/scripts/explainer.mjs update <project>` shows which engine files change, which engine files you edited yourself, and which pinned packages move. Nothing changes until you run it again with `--yes`. Then only `src/engine/` and the pinned versions in `package.json` are replaced, and `npm install` runs. The installed version is in `.explainer-video-version`. Ask the skill to "update the video engine" and it does this for you.

## What it does not do

- No voice-over and no music.
- It does not edit the content of your logo or generate images.
- It does not post to LinkedIn; the hand-off only prepares the files.
- Recordings: cutting, joining and captions only, and not yet run end-to-end on real recordings.
- Clips: no music, B-roll, zooms or effects, no automatic choice of moments without you, no face detection on Windows and Linux, no speaker recognition by voice.
- Screen demos: no sound, no payments or purchases, no typing of credentials, no Wayland. Not tested on Windows and Linux.
- It is not a replacement for Remotion's own agent skill. For Remotion work outside these scenes, install that one: `npx skills add remotion-dev/skills`.

## Tests

```
cd explainer-video
node --test tests/*.test.mjs
```

`cut`, `formats`, `literals`, `cli`, `package`, `screen-model` and `clip-model` run in seconds without network. `project.test.mjs` scaffolds a fresh project with `npm install`, typechecks it, renders a still of every scene type in both formats with two test brands, tries a local font file and a custom scene, and renders a full 4:5 video. It needs the network on its first run and takes a few minutes. `screen.test.mjs` scaffolds its own project, checks the steps, events and demo schemas, plays a real walkthrough in Chromium against a local page it serves itself, checks that a final action is stopped, and renders stills and a short 4:5 ScreenDemo that ffprobe checks; it also needs ffmpeg on PATH. `clips.test.mjs` scaffolds its own project, checks clip.json and the caption fields of brand.json, makes a short video with ffmpeg, cuts a clip from it with a hand-written transcript and renders stills in three formats and a video with two brands that differ in font, colours and highlight; transcription and face detection are not run there. Set `EXPLAINER_VIDEO_SKIP_SLOW=1` to skip the slow files, or `EXPLAINER_VIDEO_KEEP=<folder>` to keep the stills and the video.

The literals test enforces that no component or scene holds a hex colour, a colour function, a CSS colour name, a font name or a logo path: they all come from `brand.json`.
