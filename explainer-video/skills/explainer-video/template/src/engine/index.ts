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
export {
  parseBrand,
  parseStoryboard,
  parseJob,
  parseEdit,
  parseSteps,
  parseEvents,
  parseDemo,
  parseScreenDemo,
  assertVariants,
  RefusedError,
} from "./model/validate.mjs";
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

// Screen demos: web walkthroughs and desktop recordings with zoom, cursor and step labels
export {
  SCREEN_FORMATS,
  SCREEN_FORMAT_NAMES,
  SCREEN_SAFE_ZONES,
  LANDSCAPE_SAFE_ZONE,
  screenFormatOf,
  safeZoneOf,
} from "./model/formats.mjs";
export type { ScreenFormatName } from "./model/formats.mjs";
export { stepsSchema, stepSchema, targetSchema, blurEntrySchema, TARGET_ROLES, PRESS_KEYS, STEP_ACTIONS } from "./model/walkthrough.mjs";
export type { Walkthrough, Step, Target } from "./model/walkthrough.mjs";
export { eventsSchema, demoSchema, screenDemoSchema, blurRegionSchema } from "./model/screen.mjs";
export type { ScreenEvents, DemoSettings, DemoSettingsInput, ScreenDemoData } from "./model/screen.mjs";
export { buildScreenDemo, screenTimeline, frameOfRecording, ZOOM_BY_DEFAULT, NAVIGATION_HOLD } from "./model/screen-props.mjs";
export { ZOOM_DEFAULTS, zoomKeyframes, zoomAt, targetPlan } from "./model/zoom.mjs";
export type { ZoomTarget, ZoomKeyframe, ZoomOptions } from "./model/zoom.mjs";
export { CURSOR_DEFAULTS, buildCursorTrack, cursorAt, ripplesAt, pressAt, simplifyPath, roundCorners } from "./model/cursor.mjs";
export type { CursorSample, CursorTrack } from "./model/cursor.mjs";
export { SCREEN_LAYOUTS, fitStage, cropWindow, fitScale } from "./model/reframe.mjs";
export type { ScreenLayout, CropWindow, StageRect } from "./model/reframe.mjs";
export { classifyAction, paymentWord, finalWord, secretFieldWord, secretTextReason } from "./model/safety.mjs";
export { cubicBezier, cameraEase, cursorEase } from "./model/ease.mjs";
export { ScreenDemo } from "./screen/ScreenDemo";
export type { ScreenDemoProps } from "./screen/ScreenDemo";
export { ScreenStage } from "./screen/ScreenStage";
export { CursorLayer } from "./screen/CursorLayer";
export { BlurLayer, activeBlur } from "./screen/BlurLayer";
export type { BlurRegion } from "./screen/BlurLayer";
export { StepLabel } from "./screen/StepLabel";
export type { ScreenLabel } from "./screen/StepLabel";
export { ScreenCompositions } from "./screen/Compositions";
export { calculateScreenDemoMetadata } from "./screen/metadata";

// Clips: a fragment of a longer video with brand captions, a name line and a credit line
export { clipSchema, clipDataSchema } from "./model/clip-schema.mjs";
export { CLIP_FORMAT_NAMES, DEFAULT_CLIP_FORMATS, DEFAULT_END_CARD_SECONDS, CLIP_LINES, CLIP_MAX_ZOOM } from "./model/clip.mjs";
export { applyCorrections, joinSplitWords, buildSegments, toClipMs, buildShots, dropFlash, clipCaptions, nameWindow, otherNameWindow, buildClip, faceLine, frameShot } from "./model/clip.mjs";
export type { ClipConfig, ClipData } from "./model/clip-schema.mjs";
export type { ClipWord, ClipShot, ClipSegment, ClipFormat, FaceSample } from "./model/clip.mjs";
export { parseClip, parseClipData } from "./model/validate.mjs";
export { Clip, clipFrames, endCardFrames } from "./clip/Clip";
export type { ClipProps } from "./clip/Clip";
export { ClipCompositions } from "./clip/Compositions";
export { calculateClipMetadata } from "./clip/metadata";

// Caption style from brand.json > captions
export { resolveCaptionStyle, captionBandAt, forFormat, CAPTION_DEFAULTS } from "./model/caption-style.mjs";
export type { CaptionStyle, HighlightStyle, CaptionPosition, CaptionFormat } from "./model/caption-style.mjs";
export { HIGHLIGHT_STYLES, CAPTION_POSITIONS, CLIP_FORMATS } from "./model/brand.mjs";
