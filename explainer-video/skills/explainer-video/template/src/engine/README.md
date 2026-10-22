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

## Command line

`node src/engine/cli/video.mjs check | stills | render | studio | browser` and
`node src/engine/cli/recordings.mjs doctor | prepare | transcribe | edit | stills | render`.
The `npm run` scripts in `package.json` call these.
