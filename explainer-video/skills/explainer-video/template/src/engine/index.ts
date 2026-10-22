// The public API of the engine. Import from "./engine" (or "../engine") in your own
// compositions; everything under src/engine/ is replaced by `explainer-video update`.

// Brand, variants and layout
export { BrandProvider, VariantScope, useTheme, useLayout, computeLayout } from "./brand/theme";
export type { Theme, Layout, Rect } from "./brand/theme";
export { useBrandFont } from "./brand/fonts";
export { resolvePalette, resolvePalettes, contrastWarnings, faceShadow } from "./model/palette.mjs";
export type { Palette, VariantName } from "./model/palette.mjs";

// Formats, safe zones, frame rates and the render preset
export {
  FORMATS,
  FORMAT_NAMES,
  SAFE_ZONES,
  SUPPORTED_FPS,
  DEFAULT_FPS,
  formatOf,
  defaultMaxWordsPerPage,
} from "./model/formats.mjs";
export type { FormatName, SafeZone } from "./model/formats.mjs";
export { RENDER_PRESET } from "./model/presets.mjs";
export { SafeZoneGuide } from "./layout/SafeZoneGuide";

// Schemas and validation
export { brandSchema, SYSTEM_FONT_STACK } from "./model/brand.mjs";
export type { Brand, BrandInput } from "./model/brand.mjs";
export { storyboardSchema, sceneSchema, SCENE_TYPES } from "./model/storyboard.mjs";
export type { Storyboard, StoryboardInput, Scene, SceneInput } from "./model/storyboard.mjs";
export { jobSchema, editSchema } from "./model/recording.mjs";
export type { Job, Edit } from "./model/recording.mjs";
export { parseBrand, parseStoryboard, parseJob, parseEdit, assertVariants, RefusedError } from "./model/validate.mjs";
export { buildTimeline, totalFrames, toFrames } from "./model/timeline.mjs";
export { breakUrl, bareUrl } from "./model/url.mjs";

// Building blocks for scenes
export { Backdrop } from "./components/Backdrop";
export { Logo } from "./components/Logo";
export { Content, SceneFrame, sizeFor } from "./components/Content";
export type { SceneFrameProps } from "./components/Content";
export { SceneShell, PlaceScene, useSceneClock, useEnter } from "./components/SceneShell";
export type { SceneClock } from "./components/SceneShell";
export { Chrome } from "./components/Chrome";
export { ramp, span, stagger, inOut, out, overshoot } from "./components/motion";

// Scenes: each one renders on its own, inside <BrandProvider> and <PlaceScene>
export { TitleScene } from "./scenes/TitleScene";
export type { TitleSceneProps } from "./scenes/TitleScene";
export { NumberScene } from "./scenes/NumberScene";
export type { NumberSceneProps } from "./scenes/NumberScene";
export { BarsScene } from "./scenes/BarsScene";
export type { BarsSceneProps } from "./scenes/BarsScene";
export { ChecklistScene } from "./scenes/ChecklistScene";
export type { ChecklistSceneProps } from "./scenes/ChecklistScene";
export { BeforeAfterScene } from "./scenes/BeforeAfterScene";
export type { BeforeAfterSceneProps } from "./scenes/BeforeAfterScene";
export { StatementScene } from "./scenes/StatementScene";
export type { StatementSceneProps } from "./scenes/StatementScene";
export { ClosingScene } from "./scenes/ClosingScene";
export type { ClosingSceneProps } from "./scenes/ClosingScene";
export { SceneView, showsLogo } from "./scenes/SceneView";
export { defineCustomScene } from "./scenes/define";
export type { CustomSceneDefinition, CustomSceneRegistry, CustomSceneProps } from "./scenes/define";
export type { SceneProps } from "./scenes/types";

// Storyboard explainer
export { Explainer } from "./explainer/Explainer";
export type { ExplainerProps } from "./explainer/Explainer";
export { ExplainerCompositions } from "./explainer/Compositions";
export { makeExplainerMetadata } from "./explainer/metadata";

// Recordings (experimental: not yet run end-to-end on real recordings)
export { CUT_DEFAULTS, FILLERS, fillersFor, keepSegments, makeCut, normalizeWord } from "./model/cut.mjs";
export type { Word, Segment, Cut, CutOptions } from "./model/cut.mjs";
export { wordsToCaptions, paginateCaptions, DEFAULT_COMBINE_MS } from "./model/captions.mjs";
export { SegmentPlayer, segmentTimeline, segmentsDurationInFrames } from "./recording/SegmentPlayer";
export type { PlayedSegment, SegmentInfo } from "./recording/SegmentPlayer";
export { CaptionLayer } from "./recording/CaptionLayer";
export type { CaptionLayerProps, CaptionSurface, SurfaceRange } from "./recording/CaptionLayer";
export { Recording, editSegments, recordingTimeline } from "./recording/Recording";
export type { RecordingProps } from "./recording/Recording";
export { RecordingCompositions } from "./recording/Compositions";
export { calculateRecordingMetadata } from "./recording/metadata";
