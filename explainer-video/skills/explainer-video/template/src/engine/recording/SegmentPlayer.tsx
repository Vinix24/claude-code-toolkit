// Plays kept segments of one or more clips back to back. Ported from AnimatedVideo in the
// iPhone edit, without its fixed camera timeline: the caller decides per segment how to
// frame it (for example a punch-in on every other cut) through segmentStyle or renderSegment.
//
// Experimental: not yet run end-to-end on real recordings.

import React from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useVideoConfig } from "remotion";

/** A kept stretch of a clip. start and end are seconds in the source clip. */
export type PlayedSegment = { src: string; start: number; end: number };

export type SegmentInfo = {
  index: number;
  /** First frame of this segment on the player's timeline. */
  from: number;
  durationInFrames: number;
  segment: PlayedSegment;
};

/**
 * Frame ranges per segment at a frame rate. Rounded from the running total, so the ranges
 * add up exactly and a 60 fps source renders at 30 or 60 without drift.
 */
export const segmentTimeline = (segments: readonly PlayedSegment[], fps: number): (SegmentInfo & { trimBefore: number })[] => {
  let offset = 0;
  const result: (SegmentInfo & { trimBefore: number })[] = [];
  segments.forEach((segment, index) => {
    const length = segment.end - segment.start;
    const from = Math.round(offset * fps);
    const to = Math.round((offset + length) * fps);
    offset += length;
    if (to > from) {
      result.push({ index, from, durationInFrames: to - from, segment, trimBefore: Math.round(segment.start * fps) });
    }
  });
  return result;
};

export const segmentsDurationInFrames = (segments: readonly PlayedSegment[], fps: number) =>
  Math.round(segments.reduce((sum, s) => sum + (s.end - s.start), 0) * fps);

const sourceOf = (src: string) => (/^https?:\/\//i.test(src) ? src : staticFile(src));

export const SegmentPlayer: React.FC<{
  segments: readonly PlayedSegment[];
  /** "cover" fills the frame and crops; "contain" shows the whole clip. */
  fit?: "cover" | "contain";
  /** Style per segment, for example a transform for a punch-in. */
  segmentStyle?: (info: SegmentInfo) => React.CSSProperties | undefined;
  /** Full control: wrap or replace the video of a segment. */
  renderSegment?: (info: SegmentInfo, video: React.ReactNode) => React.ReactNode;
  volume?: number;
  muted?: boolean;
}> = ({ segments, fit = "cover", segmentStyle, renderSegment, volume, muted }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {segmentTimeline(segments, fps).map(({ trimBefore, ...info }) => {
        const video = (
          <OffthreadVideo
            src={sourceOf(info.segment.src)}
            trimBefore={trimBefore}
            trimAfter={trimBefore + info.durationInFrames}
            volume={volume}
            muted={muted}
            style={{ width: "100%", height: "100%", objectFit: fit }}
          />
        );
        return (
          <Sequence key={info.index} from={info.from} durationInFrames={info.durationInFrames} name={`segment ${info.index + 1}`}>
            {renderSegment ? (
              renderSegment(info, video)
            ) : (
              <AbsoluteFill style={segmentStyle?.(info)}>{video}</AbsoluteFill>
            )}
          </Sequence>
        );
      })}
    </>
  );
};
