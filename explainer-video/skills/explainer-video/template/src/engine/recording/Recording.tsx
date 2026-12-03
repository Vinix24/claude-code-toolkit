// A recording edit: the brand title card, the kept segments of every clip in order, and
// the closing card, with brand captions over the video.
//
// Experimental: not yet run end-to-end on real recordings.

import React from "react";
import { AbsoluteFill, Sequence, useVideoConfig } from "remotion";
import type { Brand } from "../model/brand.mjs";
import type { Edit } from "../model/recording.mjs";
import { toFrames } from "../model/timeline.mjs";
import { BrandProvider } from "../brand/theme";
import { Backdrop } from "../components/Backdrop";
import { SceneShell } from "../components/SceneShell";
import { SafeZoneGuide } from "../layout/SafeZoneGuide";
import { ClosingScene } from "../scenes/ClosingScene";
import { TitleScene } from "../scenes/TitleScene";
import { CaptionLayer } from "./CaptionLayer";
import { SegmentPlayer, segmentsDurationInFrames, type PlayedSegment } from "./SegmentPlayer";

export type RecordingProps = {
  brand?: Brand;
  edit?: Edit;
  safeZoneGuide?: boolean;
};

/** All kept segments of all clips, in order. */
export const editSegments = (edit: Edit): PlayedSegment[] =>
  edit.clips.flatMap((clip) => clip.segments.map((s) => ({ src: clip.src, start: s.start, end: s.end })));

/** Title, recording and closing lengths in frames. */
export const recordingTimeline = (edit: Edit, fps: number) => {
  const title = toFrames(edit.titleSeconds, fps);
  const body = segmentsDurationInFrames(editSegments(edit), fps);
  const closing = toFrames(edit.closingSeconds, fps);
  return { title, body, closing, total: title + body + closing };
};

export const Recording: React.FC<RecordingProps> = ({ brand, edit, safeZoneGuide }) => {
  const { fps } = useVideoConfig();
  if (!brand || !edit) {
    throw new Error("The recording needs a brand and an edit. Render it with src/engine/cli/recordings.mjs.");
  }
  const timeline = recordingTimeline(edit, fps);
  const closingFrom = timeline.title + timeline.body;
  return (
    <BrandProvider brand={brand} captionBand>
      <Backdrop />
      <Sequence from={0} durationInFrames={timeline.title} name="title card">
        <SceneShell durationInFrames={timeline.title} first>
          <TitleScene {...edit.title} />
        </SceneShell>
      </Sequence>
      <Sequence from={timeline.title} durationInFrames={timeline.body} name="recording">
        <AbsoluteFill>
          <SegmentPlayer segments={editSegments(edit)} fit={edit.fit} />
        </AbsoluteFill>
      </Sequence>
      <Sequence from={closingFrom} durationInFrames={timeline.closing} name="closing card">
        <Backdrop />
        <SceneShell durationInFrames={timeline.closing} last>
          <ClosingScene {...edit.closing} />
        </SceneShell>
      </Sequence>
      {edit.captions.length > 0 ? (
        <CaptionLayer captions={edit.captions} maxWordsPerPage={edit.maxWordsPerPage} endFrame={closingFrom} surface="face" />
      ) : null}
      {safeZoneGuide ? <SafeZoneGuide /> : null}
    </BrandProvider>
  );
};
