---
name: video-clips
description: Cuts short clips out of a podcast, interview, talk or any other video and gives them captions in the user's own brand, with the active word marked, a name line and a credit line, in 9:16 for Reels, Shorts and TikTok, 4:5 and 16:9 for the LinkedIn feed and YouTube. Transcribes on the user's own computer, crops vertical formats on the face in view per camera shot, never rewrites what was said, and renders with Remotion. Font, colours, logo, the mark on the active word (a box, a colour, an underline or none), caption size and place, the lines and the end card are set in one file, brand.json. Use when the user wants clips, fragments, shorts, reels or highlights from a podcast, video or recording, wants captions or subtitles burned into a video in their brand, or wants a vertical version of a horizontal video.
argument-hint: "[video file]"
---

# Video clips

You cut clips from a longer video and caption them in the user's brand. The clip says what
was said: you fix words the transcription got wrong, and you never rewrite, add or reorder
what the speaker said. You never publish or upload anything.

This skill uses the project and the engine of the `explainer-video` skill in this plugin.
The plugin's tool, below as `$EV`:

```
node "${CLAUDE_SKILL_DIR}/../explainer-video/scripts/explainer.mjs" <command>
```

The clip tool runs inside the project, below as `$CLIPS`: `node src/engine/cli/clips.mjs <command>`.

## 1. The project and the brand

A folder with `.explainer-video-version` is a project: use it. Run `$EV update <project> --json`
once; if `src/engine/cli/clips.mjs` is missing or `upToDate` is false, show the user what an
update changes and run `$EV update <project> --yes` after their OK.

No project yet: follow steps 1 to 3 of the `explainer-video` skill (ask for logo, colours,
website and font; show the Remotion licence line and scaffold only after a yes; write
`brand.json`; `npm run check`). The licence line, word for word:

> Remotion is free for individuals, for-profit organisations with up to 3 employees,
> non-profits and evaluation. Larger companies need a Remotion Company License (remotion.pro).

Then ask how the captions should look, and write it into `brand.json`. Everything is optional;
without it the active word sits in a box in the accent colour.

```json
"captions": {
  "highlight": { "style": "box", "color": "#FCA311", "textColor": "#14213D", "radius": 12, "thickness": 8 },
  "color": "#FFFFFF",
  "weight": 800,
  "uppercase": false,
  "scale": 1,
  "position": "bottom",
  "offsetY": 0,
  "maxWordsPerPage": { "9x16": 3, "4x5": 5, "16x9": 7 }
},
"clips": { "formats": ["9x16", "16x9"], "nameLine": true, "creditLine": true, "lineScale": 1, "endCard": false, "endCardSeconds": 2.5 }
```

- `highlight.style`: `box` (a filled box behind the active word), `color` (the word in a
  colour), `underline` (a line under it, `thickness` in pixels) or `none`. `color` defaults to
  the accent; `textColor` is the text on a box.
- `color`: the colour of the other words and of the name line. Set it for a light brand:
  captions lie over video, so they need a light colour.
- `clips.lineScale` (0.6 to 2) sizes the name and credit lines; raise it when they are small on a phone.
- `scale` (0.5 to 1.6), `position` (`bottom`, `middle`, `top`), `offsetY` (pixels, down is
  positive) and `maxWordsPerPage` take one value, or a value per format.
- A font file of the user's own: `"font": {"source": "local", "family": "Brand Sans", "files":
  [{"path": "fonts/BrandSans.woff2", "weight": "100 900"}]}` with the file in `public/fonts/`.
- `src/engine/examples/` in the project holds complete examples: `brand.example.json`,
  `brand.local-font.example.json` and `clip.example.json`.

## 2. What works here

Run `$CLIPS doctor`. ffmpeg and ffprobe must be on PATH, and Python 3 with one Whisper package.
If something is missing, give the user the install line from the report. Never install system
software yourself. Face detection uses Apple's Vision framework and exists on macOS only: say
so to a user on Windows or Linux, where the crop is centred unless you set `focus` (step 4).

## 3. Find the moments

With a clip the user already cut, or start and end times they give, skip to step 4.

Otherwise transcribe the whole video once:

```
$CLIPS transcript <video> --language <nl|en|...> --terms "Name, Product, Term"
```

`--terms` lists names and terms Whisper should spell right. It writes
`clips/_transcripts/<name>.txt`: one sentence per line with its start and end in seconds. Read
it and propose clips of 20 to 60 seconds: one thought each, that starts on a sentence that
stands on its own and ends on a point. Show the user the list (start, end, first and last
words, one line on why) and let them choose. Do not pick a moment because it sounds
sensational when the speaker qualifies it a sentence later.

## 4. clip.json

One folder per clip, `clips/<name>/clip.json`. Every time is in seconds of the source video.

```json
{
  "source": "/path/to/episode.mp4",
  "start": 754.2,
  "end": 801.6,
  "language": "en",
  "terms": ["Example Studio"],
  "name": "Sam Example",
  "credit": "From The Example Show, episode 12",
  "speaker": "left"
}
```

- `name` is the speaker's name line, `credit` the line that says where the clip is from. Ask
  the user for both; leave out what they do not want.
- `speaker` tells two cameras apart: `left` or `right` is the side of their own picture the
  speaker sits on; `any` (the default) counts every face. The name line only shows while the
  speaker is in view, so the other person never gets the speaker's name.
- `otherName` is the other person in a two-camera clip. It shows when their face comes into
  view and needs `speaker` set to `left` or `right`.
- Optional: `cut` (stretches to remove inside the clip), `words` (corrections, below),
  `focus` (aim the crop by hand: `{"from": 780, "to": 786.5, "x": 0.35, "y": 0.3}` as
  fractions of the picture), `closing` (`text` and `url` of the end card), `model`
  (a Whisper model, default `turbo`), `sceneThreshold` (camera-change sensitivity, 0.3).

Then:

```
$CLIPS prepare clips/<name>
$CLIPS transcribe clips/<name>
$CLIPS faces clips/<name>
$CLIPS shots clips/<name>
$CLIPS words clips/<name>
```

`words` prints every word with its number and time. Read all of it against what you know of
the subject and fix what was misheard, by number:

```json
"words": [
  { "from": 9, "to": 10, "replace": ["Kubernetes."] },
  { "from": 68, "replace": [] },
  { "from": 12, "replace": [{ "word": "a", "start": 760.1, "end": 760.2 }, { "word": "new", "start": 760.2, "end": 760.5 }] }
]
```

The same number of words keeps each word's time; one word for several takes the time of the
whole stretch; any other count needs a start and an end per word. `"replace": []` removes
words, which is how the other person's "yes" and "mm" stay out of the speaker's captions
(they stay audible). Rules:

- **Fix spelling and mishearing only.** If the speaker said something clumsy, it stays.
- **When you are not sure what was said, ask the user**, or leave it and say which words you doubt.
- Set `start` and `end` on word boundaries from the list, a little before the first word and
  after the last. Changing them by more than a second makes a new working copy and a new
  transcript, and the word numbers then move: set the times first, the corrections after.
- A `cut` in the middle is visible as a small jump unless it lands on a camera change. Say so.

## 5. Edit, stills, render

```
$CLIPS edit clips/<name>
$CLIPS stills clips/<name>
```

`edit` prints the caption text; read it once more. `stills` renders one still per camera shot
with the safe zone drawn in, into `out/<name>-<format>-stills/` with a `contact-sheet.png`.
**Open the contact sheets and look**: the face is in view and not cut off, captions fit and do
not cover the mouth, the name line sits on the right person, nothing private is on screen. If
you cannot view images, say so and do not claim the check passed. Fix and repeat. Then:

```
$CLIPS render clips/<name>
```

It writes `out/<name>-<format>.mp4` (H.264, the frame rate of the source) for the formats in
`brand.json > clips.formats`, or `--format 9x16,4x5,16x9`. `$CLIPS make clips/<name>` runs
every step in order, for a clip whose corrections are already in. `--brand other.json` renders
with another brand file. Report the paths, the durations and anything you doubted.

## Limits to tell the user

- With one mixed video, the picture shows whoever the editor cut to, which is often the
  listener. Only a separate camera file of the speaker fixes that.
- A 16:9 source in 9:16 is enlarged about two times: 1080p looks soft, 4K does not.
- Rights: a clip from someone else's show needs their OK before it is published. Ask; never assume.
- Not in scope: music, B-roll, zooms and effects, automatic "viral" scoring, posting.
