// Example: engine scenes used on their own in your own composition, next to a video and
// captions, without a storyboard. This file is yours: `explainer-video update` never
// touches it. Copy it as the start of your own compositions.
//
// Everything on screen comes from the input props, so the same composition renders any
// brand: a clip (kept segments of a file in public/, or none for the brand background),
// captions in milliseconds, and the text of three scenes.

import React from "react";
import { AbsoluteFill, type CalculateMetadataFunction } from "remotion";
import type { Caption } from "@remotion/captions";
import {
  Backdrop,
  BrandProvider,
  CaptionLayer,
  ChecklistScene,
  ClosingScene,
  NumberScene,
  PlaceScene,
  SafeZoneGuide,
  SegmentPlayer,
  parseBrand,
  segmentsDurationInFrames,
  type Brand,
  type ChecklistSceneProps,
  type ClosingSceneProps,
  type NumberSceneProps,
  type PlayedSegment,
} from "../engine";

export type SceneOverVideoProps = {
  brand?: Brand;
  segments?: PlayedSegment[];
  captions?: Caption[];
  number?: NumberSceneProps;
  checklist?: ChecklistSceneProps;
  closing?: ClosingSceneProps;
  safeZoneGuide?: boolean;
};

const SECONDS = { number: [1, 4.5], checklist: [5, 11], closing: 4 } as const;

export const SceneOverVideo: React.FC<SceneOverVideoProps> = ({
  brand,
  segments = [],
  captions = [],
  number,
  checklist,
  closing,
  safeZoneGuide,
}) => {
  if (!brand) {
    throw new Error("SceneOverVideo needs a brand in its input props.");
  }
  return (
    <BrandProvider brand={brand}>
      <ExampleTimeline segments={segments} captions={captions} number={number} checklist={checklist} closing={closing} />
      {safeZoneGuide ? <SafeZoneGuide /> : null}
    </BrandProvider>
  );
};

const ExampleTimeline: React.FC<Omit<SceneOverVideoProps, "brand" | "safeZoneGuide"> & { segments: PlayedSegment[]; captions: Caption[] }> = ({
  segments,
  captions,
  number,
  checklist,
  closing,
}) => {
  const fps = 30;
  const end = exampleDuration(segments, fps);
  const closingFrom = end - SECONDS.closing * fps;
  return (
    <>
      {segments.length > 0 ? (
        <AbsoluteFill>
          <SegmentPlayer segments={segments} />
        </AbsoluteFill>
      ) : (
        <Backdrop />
      )}
      {number ? (
        <PlaceScene from={SECONDS.number[0] * fps} durationInFrames={(SECONDS.number[1] - SECONDS.number[0]) * fps}>
          <NumberScene {...number} />
        </PlaceScene>
      ) : null}
      {checklist ? (
        <PlaceScene from={SECONDS.checklist[0] * fps} durationInFrames={(SECONDS.checklist[1] - SECONDS.checklist[0]) * fps}>
          <ChecklistScene {...checklist} />
        </PlaceScene>
      ) : null}
      {closing ? (
        <PlaceScene from={closingFrom} durationInFrames={SECONDS.closing * fps} last>
          <ClosingScene {...closing} background />
        </PlaceScene>
      ) : null}
      <CaptionLayer captions={captions} endFrame={closingFrom} />
    </>
  );
};

/** At least 15 seconds, or as long as the clip plus the closing card. */
const exampleDuration = (segments: PlayedSegment[], fps: number) =>
  Math.max(15 * fps, segmentsDurationInFrames(segments, fps) + SECONDS.closing * fps);

export const calculateSceneOverVideoMetadata: CalculateMetadataFunction<SceneOverVideoProps> = ({ props }) => {
  const brand = parseBrand(props.brand);
  return {
    fps: 30,
    durationInFrames: exampleDuration(props.segments ?? [], 30),
    props: { ...props, brand },
  };
};
