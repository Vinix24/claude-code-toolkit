# src/engine

The video engine of this project. It is replaced as a whole when you run the plugin's
`update` command, so do not edit files here: put your own scenes in `src/scenes/custom/`
and your own compositions next to `src/Root.tsx`. `manifest.json` records the hash of every
engine file, so an update can tell you which ones you changed.

Import everything from this folder's `index.ts`:

```tsx
import { BrandProvider, PlaceScene, ChecklistScene, CaptionLayer, SAFE_ZONES } from "./engine";
```

## Brand

- `BrandProvider({ brand, lang?, captionBand? })`: loads the font and provides the brand. It
  paints no background, so it can sit over video. Add `<Backdrop />` for the brand background.
- `VariantScope({ variant })`: renders its children with `"default"` or `"light"` colours.
- `useTheme()`: `palette` (background, surface, accent, text, muted, onAccent, faint, line,
  accentSoft, glow, shadow, backdrop), `fontFamily`, `logoSrc`, `faceShadow`, `palettes`.
- `useLayout()` / `computeLayout(width, height, captionBand)`: the safe rectangle, its centre,
  the content area clear of chrome and caption band, and where the chrome sits.
- `parseBrand(json)` and `brandSchema` validate `brand.json`.

## Formats

- `FORMATS`, `FORMAT_NAMES`, `formatOf(width, height)`.
- `SAFE_ZONES["9x16" | "4x5"]`: `safe {left, top, right, bottom}`, `centerX`, `captionBand
  {top, bottom}`, `captionBandDefault`, `captions {fontSize, minFontSize, maxWidth, maxLines,
  maxWordsPerPage}`. 9:16: safe x 65 to 940, y 269 to 1248, centre x 502, band 1050 to 1200,
  3 words. 4:5: safe x 60 to 1020, y 60 to 1210, centre 540, band 1030 to 1170, 5 words.
- `defaultMaxWordsPerPage(format)`, `SUPPORTED_FPS` (30, 60), `DEFAULT_FPS`, `RENDER_PRESET`.
- `<SafeZoneGuide />`: development overlay. Never in a published video.

## Scenes

`TitleScene`, `NumberScene`, `BarsScene`, `ChecklistScene`, `BeforeAfterScene`,
`StatementScene`, `ClosingScene`. Props are the storyboard fields of that type plus
`variant` and `background`. On their own, wrap them in
`<PlaceScene from={...} durationInFrames={...}>`, which adds the clock and the fade.
Building blocks for your own scenes: `Content`, `SceneFrame`, `Logo`, `Backdrop`,
`useSceneClock`, `useEnter`, `ramp`, `span`, `stagger`, `defineCustomScene`.

## Storyboards

`ExplainerCompositions({ customScenes })` registers `explainer-4x5` and `explainer-9x16`.
`parseStoryboard`, `storyboardSchema`, `buildTimeline`.

## Recordings (experimental, not yet run end-to-end on real recordings)

- `keepSegments(words, { pad, endPad, mergeGap, fillers, sourceDuration })` with
  `CUT_DEFAULTS` (0.12, 0.30, 0.15 seconds) and `FILLERS` / `fillersFor(language)`.
- `makeCut(segments)`: `toCut(sourceSeconds)` (null when cut away) and `toSource(cutSeconds)`.
- `wordsToCaptions(words, cut, offsetMs)` gives `@remotion/captions` captions;
  `paginateCaptions(captions, { maxWordsPerPage })` makes the pages.
- `SegmentPlayer({ segments, fit, segmentStyle?, renderSegment? })`: segments are
  `{ src, start, end }` in source seconds; a 60 fps source renders at 30 or 60.
- `CaptionLayer({ captions, maxWordsPerPage?, endFrame?, surface?, cardVariant?, ... })`:
  the active word in an accent box, inactive words with the brand's face shadow on video
  (`"face"`) or in the card variant's text colour (`"card"`).
- `RecordingCompositions` registers `recording-4x5` and `recording-9x16`.

## Clips

A fragment of a longer video with captions, a name line and a credit line. A folder under
`clips/` holds `clip.json`; `examples/clip.example.json` shows every field. Tested on macOS only.

- `clipSchema` / `parseClip` (clip.json) and `clipDataSchema` / `parseClipData` (the edit).
- `joinSplitWords`, `applyCorrections(words, corrections)`, `buildSegments({start, end, cut})`,
  `toClipMs`, `buildShots({cameraCuts, faces, segments, speaker, focus})`, `dropFlash`,
  `clipCaptions`, `nameWindow`, `otherNameWindow`, `buildClip`: the edit, as pure functions in `model/clip.mjs`.
- `frameShot(shot, source, format)`: place and size of the source picture for one shot;
  `faceLine(format)`, `CLIP_MAX_ZOOM` (1.12), `CLIP_LINES`.
- `Clip({ brand, clip, guides?, muted? })`, `ClipCompositions` (`clip-9x16`, `clip-4x5`, `clip-16x9`, at the frame rate of the
  source); `clip/entry.tsx` registers only those, so `clips.mjs` renders them in every project.
- `cli/faces.swift` finds faces with Apple's Vision framework (macOS only).

## Caption style

`brand.json > captions` sets how `CaptionLayer` looks; `examples/brand.example.json` shows
every field. `resolveCaptionStyle(brand, palette, format)` gives the highlight (`box`,
`color`, `underline`, `none`), colour, weight, uppercase, scale, position, offset and words
per page; `captionBandAt(zone, position, offsetY)` gives the band. A prop on `CaptionLayer`
wins over the brand.

## Screen demos

A recording (`recording.mp4`) plus `events.json`, and optionally `demo.json`, in a folder under
`walkthroughs/`. Built for macOS, Windows and Linux; tested on macOS only.

- `SCREEN_FORMATS` (16x9 1920x1080, 4x5, 9x16), `SCREEN_SAFE_ZONES`, `LANDSCAPE_SAFE_ZONE`
  (16:9: x 96 to 1824, y 54 to 1016, centre 960; an assumption, like the 4:5 bottom),
  `screenFormatOf`, `safeZoneOf`. `computeLayout` uses the 16:9 zone too.
- `SCREEN_LAYOUTS[format]`: the stage rectangle, its corner radius, where the step label sits and
  the default zoom (1.5 in 16:9, 1.7 in 4:5, 1.8 in 9:16). `fitStage(area, source, fit)`,
  `cropWindow({source, stage, scale, focus})` (the visible window and the transform), `fitScale`.
- `zoomKeyframes(targets, view, options)` and `zoomAt(keyframes, t)` with `ZOOM_DEFAULTS`
  (lead 0.3, easeIn 0.7, hold 0.9, easeOut 0.8, pan 0.9 seconds); `targetPlan` frames one target.
- `buildCursorTrack(samples, clicks)`, `cursorAt(track, t)`, `ripplesAt`, `pressAt`,
  `simplifyPath`, `roundCorners`.
- `stepsSchema` (steps.json), `eventsSchema`, `demoSchema`, `screenDemoSchema`, and
  `parseSteps`, `parseEvents`, `parseDemo`, `parseScreenDemo`.
- `classifyAction`, `paymentWord`, `finalWord`, `secretFieldWord`, `secretTextReason`: the
  safety rules of the web runner.
- `buildScreenDemo({events, demo, src})`, `screenTimeline`, `frameOfRecording`.
- Components: `ScreenDemo` (cards, stage, labels), `ScreenStage`, `CursorLayer`, `BlurLayer`,
  `StepLabel`. `ScreenCompositions` registers `screen-16x9`, `screen-4x5` and `screen-9x16`;
  `screen/entry.tsx` registers only those, so `screen.mjs` renders them in every project.

## Command line

`node src/engine/cli/video.mjs check | stills | render | studio | browser`,
`node src/engine/cli/recordings.mjs doctor | prepare | transcribe | edit | stills | render`,
`node src/engine/cli/clips.mjs doctor | transcript | make | prepare | transcribe | faces | shots | words | edit | stills | render` and
`node src/engine/cli/screen.mjs doctor | web | desktop | stills | render`. `cli/lib/web-runner.mjs`
plays steps.json with Playwright, `cli/lib/desktop.mjs` records the screen with ffmpeg and
`cli/cursor_logger.py` logs the cursor without extra permissions.
The `npm run` scripts in `package.json` call these.
