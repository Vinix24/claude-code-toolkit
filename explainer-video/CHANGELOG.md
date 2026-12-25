# Changelog

## 1.3.0 (2026-12-03)

Clips: a second name line, lines you can scale, and a clip without sound.

- `clip.json > otherName`: the name of the other person in a two-camera clip. It shows in the
  first shot of at least two seconds that has their face in view, and needs `speaker` set to
  `left` or `right`.
- Name lines slide in from the left and out again, in place of a fade. The credit line stays
  and is complete on the first frame.
- `brand.json > clips.lineScale` (0.6 to 2) sizes the name and credit lines; they were small on
  a phone.
- `Clip` takes `muted`, for a clip that is used as a picture under other audio. A frozen clip
  whose frame changed every frame carried the sound of that stretch.
- Every command removes its webpack bundle from the system's temporary folder when it ends,
  also on Ctrl+C. Until now each run left a bundle behind, a copy of `src/` and `public/` of
  tens of megabytes; a day of rendering filled gigabytes.
- `screen.mjs doctor` no longer hangs when macOS does not hand over the screen; it stops after
  20 seconds and says so.

## 1.2.0 (2026-12-03)

Clips: captioned fragments of podcasts, interviews and other videos, and captions you set up
in brand.json.

- New skill `video-clips` and `node src/engine/cli/clips.mjs doctor | transcript | make |
  prepare | transcribe | faces | shots | words | edit | stills | render`. A clip folder holds
  `clip.json`: the source video, start and end, cuts in the middle, the speaker's name, a
  credit line and corrections of misheard words by number.
- `transcript` writes a whole video as sentences with their times, to pick clips from.
  Transcription stays on the user's computer; `terms` gives Whisper the names to spell right.
- 9:16, 4:5 and 16:9 at the frame rate of the source. Where the format crops the sides, the
  crop sits on the face in view per camera shot and does not move inside a shot. Camera
  changes come from ffmpeg; faces from Apple's Vision framework, on macOS only. Elsewhere the
  crop is centred and `focus` in clip.json aims it.
- The name line only shows while the speaker is in view. A clip that starts just before a
  camera change holds the first frame of the next shot instead of flashing the previous one.
  Sound fades two frames at the start, the end and every join.
- `brand.json > captions`: `highlight` (`box`, `color`, `underline` or `none`, with colour,
  text colour, radius and thickness), `color`, `weight`, `uppercase`, and `scale`, `position`,
  `offsetY` and `maxWordsPerPage` as one value or a value per format. Without it captions look
  as they did.
- `brand.json > clips`: `formats`, `nameLine`, `creditLine`, `endCard` and `endCardSeconds`.
- `CaptionLayer` reads the caption style from the brand and now knows the 16:9 safe zone.
- `transcribe.py` takes `--prompt`.
- Examples in `src/engine/examples/`: a full brand.json, one with a local font file and an
  underline, and a clip.json.
- Tested on macOS only. Face detection is not available on Windows and Linux.

## 1.1.0 (2026-10-23)

Screen recordings: branded how-it-works demos of websites and desktop programs.

- Web walkthroughs: Claude writes `walkthroughs/<name>/steps.json` (goto, click, type, hover,
  scroll, wait and press, targets by role, text or selector, a label per step) and a runner
  plays it in Chromium with Playwright 1.63.0 at a human pace, records it with recordVideo and
  writes `events.json` with each step's time, target box and click point and the cursor path.
  A sync flash before the first page ties the log to the video.
- Safety: payments and purchases are refused, secrets and login forms are never typed or
  submitted, and the runner stops before a final action (send, publish, delete and the like)
  unless the step has `confirmedByUser: true`. The rules run on the steps file and again on
  the real element before every click or Enter.
- Logins: the user logs in themselves in a visible window with a persistent profile in
  `.browser-profiles/` inside the project, which has its own `.gitignore`.
- Desktop recordings: ffmpeg from PATH (avfoundation, ddagrab or gdigrab, x11grab) without the
  system cursor, for a set time or until Enter, a region or a display, and a Python cursor
  logger that needs no Accessibility permission. `doctor` tries a 1-second capture, reports a
  missing macOS Screen Recording permission with where to grant it, and reports a locked screen.
- ScreenDemo composition in 16:9 (new, with its own safe zone), 4:5 and 9:16, 30 or 60 fps:
  eased zoom on click targets that chains close clicks into pans, the demo's own smoothed
  cursor with a click ripple in the accent colour, numbered step labels inside the safe zone,
  a window that follows the action in 4:5 and 9:16, blur over selectors (in the page while
  recording) and rectangles (in the render), and the brand title and closing cards.
- `node src/engine/cli/screen.mjs doctor | web | desktop | stills | render`; stills come with a
  contact sheet per format. `demo.json` sets cards, labels for desktop clicks, zoom, cursor,
  blur and trim.
- `playwright` 1.63.0 is added to the project's dependencies; `explainer-video update` adds it
  to existing projects.
- Built for macOS, Windows and Linux; tested on macOS only.

## 1.0.0 (2026-10-22)

First public version.

- Skill `explainer-video`: from a post or idea to a branded explainer of 30 to 60 seconds,
  in 4:5 (LinkedIn feed) and 9:16 (Reels, Shorts, TikTok), at 30 or 60 fps.
- Asks for logo, colours and website; reads the website's theme colour, CSS colours, fonts
  and logo candidates to propose a palette; downloads a logo only after the user agrees.
- Shows the Remotion licence line and installs Remotion (every package pinned at 4.0.448)
  into a project of the user's own only after consent.
- One `brand.json` per project, checked with zod: colours with derived tones, a light
  variant, a Google Font or a local font with a system fallback, the logo. Missing logo or
  colours refuse the render.
- Seven scene types (title, number, bars, checklist, before and after, statement, closing)
  plus custom scenes; storyboards checked with zod; duration from the storyboard.
- Safe zones per format as constants, a caption band kept free in 9:16, and a development
  overlay that shows them.
- Stills of every scene before the video; H.264 MP4 at CRF 20.
- Hand-off to a post file for linkedin-publisher: MP4 next to the post, `format: video`
  and `video_title` in its frontmatter.
- Managed engine folder (`src/engine/`) with an update command that never touches the
  user's files.
- Recordings, experimental and not yet run end-to-end on real recordings: ffmpeg
  normalisation (HDR tone mapping or refusal), local transcription, cutting fillers and
  silences, joining clips between the brand title and closing cards, and brand captions
  with the active word highlighted (3 words per page in 9:16, 5 in 4:5).
- Built for macOS, Windows and Linux; tested on macOS.
