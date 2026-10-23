# explainer-video

A Claude Code skill that turns a post or an idea into a short branded explainer video of 30 to 60 seconds, made with [Remotion](https://www.remotion.dev). It renders 4:5 for the LinkedIn feed and 9:16 for Reels, Shorts and TikTok.

**Remotion licence.** The skill installs Remotion into a project of yours with npm. Remotion is free for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation. Larger companies need a Remotion Company License from [remotion.pro](https://remotion.pro). The skill shows this before it installs anything and only goes on when you agree. This repository holds no Remotion code: npm fetches it. Terms: [Remotion LICENSE.md](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).

## Install

From the public marketplace, inside Claude Code:

```
/plugin marketplace add Vinix24/claude-code-toolkit
/plugin install explainer-video@claude-code-toolkit
```

The same from a terminal: `claude plugin marketplace add Vinix24/claude-code-toolkit`, then `claude plugin install explainer-video@claude-code-toolkit`. A plugin installed from the terminal loads in the next session, or after `/reload-plugins` in an open one.

Then ask for a video ("make an explainer video of this post") or start the skill yourself:

```
/explainer-video:explainer-video path/to/post.md
```

You need Node.js 18 or newer with npm. The skill sets up the project and runs `npm install` for Remotion itself. For the recordings part you also need ffmpeg, and Python with a Whisper package for transcription (see "Recordings").

Built for macOS, Windows and Linux. Tested on macOS.

## What the skill asks you

1. **Your logo**, as a file path to an SVG or PNG. If you have none at hand, it can take the logo from your website, but only after you say yes.
2. **Your colours**, two to four of them: background, surface (cards), accent and text. Background and accent are required; the others are derived when you leave them out. You may add a muted text colour, a text colour for on top of the accent, and a light "paper" variant for cards.
3. **Your website.** The skill reads its theme colour, the colours in its CSS, its fonts and its logo candidates, and proposes a palette. You confirm the final palette before anything is rendered.
4. **Your font**, optionally: a Google Font by name, or a font file of your own. A system font stack is always behind it.

Everything brand-related goes into one file, `brand.json`, checked with a zod schema. Without a logo or colours the render is refused with a message that says what is missing.

## What it installs

When you agree to the Remotion licence, the skill copies a project template into a folder you choose and runs `npm install`. That installs `remotion` and every `@remotion/*` package pinned to exactly 4.0.448, React 19.2.3, zod 4.3.6 and TypeScript 5.9.3, and downloads the Chrome Headless Shell that Remotion renders with. Nothing is installed globally. The project also pins `yauzl` to 3.4.0 through npm `overrides`: with the version Remotion pulls in, the Chrome download stalls on Node 26.

The project has two kinds of files:

| Yours | The engine's |
|---|---|
| `brand.json`, `stories/`, `recordings/`, `public/`, `src/Root.tsx`, `src/scenes/custom/`, `src/examples/` | `src/engine/` |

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

## Where data goes

This plugin is an exception to the toolkit's local-first rule in a few named places. Your posts, storyboards, recordings and renders stay on your machine.

- `npm install` downloads the packages from the npm registry, and Remotion downloads its Chrome Headless Shell from Google's storage once per project.
- A Google Font in `brand.json` is loaded from Google Fonts while rendering. A local font file is not.
- The website check fetches the page and its stylesheets from the address you give, and a logo only after you agree.
- Transcription runs locally; the Whisper package downloads its model once from Hugging Face. No audio is uploaded.

## Updating

`node <skill>/scripts/explainer.mjs update <project>` shows which engine files change, which engine files you edited yourself, and which pinned packages move. Nothing changes until you run it again with `--yes`. Then only `src/engine/` and the pinned versions in `package.json` are replaced, and `npm install` runs. The installed version is in `.explainer-video-version`. Ask the skill to "update the video engine" and it does this for you.

## What it does not do

- No voice-over and no music.
- It does not edit the content of your logo or generate images.
- It does not post to LinkedIn; the hand-off only prepares the files.
- Recordings: cutting, joining and captions only, and not yet run end-to-end on real recordings. No face tracking.
- It is not a replacement for Remotion's own agent skill. For Remotion work outside these scenes, install that one: `npx skills add remotion-dev/skills`.

## Tests

```
cd explainer-video
node --test tests/*.test.mjs
```

`cut`, `formats`, `literals`, `cli` and `package` run in seconds without network. `project.test.mjs` scaffolds a fresh project with `npm install`, typechecks it, renders a still of every scene type in both formats with two test brands, tries a local font file and a custom scene, and renders a full 4:5 video. It needs the network on its first run and takes a few minutes. Set `EXPLAINER_VIDEO_SKIP_SLOW=1` to skip it, or `EXPLAINER_VIDEO_KEEP=<folder>` to keep the stills and the video.

The literals test enforces that no component or scene holds a hex colour, a colour function, a CSS colour name, a font name or a logo path: they all come from `brand.json`.
