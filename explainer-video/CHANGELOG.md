# Changelog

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
