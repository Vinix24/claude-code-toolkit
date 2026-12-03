// The recording on its stage: a rounded card on the brand background. Inside the card one
// layer holds the recording, the blur rectangles and the cursor, all in recording pixels;
// a single transform zooms and pans that layer. The step label sits outside the card.

import React, { useMemo } from "react";
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useTheme } from "../brand/theme";
import { buildCursorTrack, cursorAt, type CursorTrack } from "../model/cursor.mjs";
import { screenFormatOf } from "../model/formats.mjs";
import { SCREEN_LAYOUTS, cropWindow, fitStage } from "../model/reframe.mjs";
import type { ScreenDemoData } from "../model/screen.mjs";
import { ZOOM_DEFAULTS, zoomAt, zoomKeyframes } from "../model/zoom.mjs";
import { BlurLayer } from "./BlurLayer";
import { CursorLayer } from "./CursorLayer";
import { StepLabel } from "./StepLabel";

/** Pointer height in recording pixels for a 1080 pixel high recording at size 1. */
const POINTER_AT_1080 = 34;

/**
 * Where the camera looks when no zoom target says so: the cursor, smoothed over two
 * seconds so the window glides instead of jitters. Null without a cursor log.
 */
const followCursor = (track: CursorTrack, t: number) => {
  if (track.segments.length === 0) {
    return null;
  }
  let x = 0;
  let y = 0;
  let n = 0;
  for (let k = -10; k <= 10; k++) {
    const p = cursorAt(track, t + k * 0.1);
    if (p) {
      x += p.x;
      y += p.y;
      n++;
    }
  }
  return n > 0 ? { x: x / n, y: y / n } : null;
};

export const ScreenStage: React.FC<{ demo: ScreenDemoData }> = ({ demo }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { palette } = useTheme();
  const format = screenFormatOf(width, height);
  if (!format) {
    throw new Error(`The screen demo has no layout for ${width}x${height}. Use 1920x1080, 1080x1350 or 1080x1920.`);
  }
  const layout = SCREEN_LAYOUTS[format];
  const { video } = demo;
  const source = { width: video.width, height: video.height };
  const stage = fitStage(layout.stage, source, demo.fit);

  const keyframes = useMemo(
    () =>
      zoomKeyframes(
        demo.targets,
        { source: { width: video.width, height: video.height }, stage: { width: stage.width, height: stage.height } },
        {
          scale: demo.zoom.scale ?? layout.zoomScale,
          lead: demo.zoom.lead ?? ZOOM_DEFAULTS.lead,
          easeIn: demo.zoom.easeIn ?? ZOOM_DEFAULTS.easeIn,
          hold: demo.zoom.hold ?? ZOOM_DEFAULTS.hold,
          easeOut: demo.zoom.easeOut ?? ZOOM_DEFAULTS.easeOut,
        },
      ),
    [demo.targets, demo.zoom, layout.zoomScale, video.width, video.height, stage.width, stage.height],
  );
  const track = useMemo(() => buildCursorTrack(demo.cursor, demo.clicks), [demo.cursor, demo.clicks]);

  const t = video.start + frame / fps;
  const zoom = zoomAt(keyframes, t);
  const focus = zoom.x !== null && zoom.y !== null ? { x: zoom.x, y: zoom.y } : followCursor(track, t);
  const crop = cropWindow({ source, stage, scale: zoom.scale, focus });
  const unit = video.height / 1080;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: stage.left,
          top: stage.top,
          width: stage.width,
          height: stage.height,
          borderRadius: layout.radius,
          overflow: "hidden",
          background: palette.surface,
          boxShadow: `0 ${Math.round(layout.radius * 1.2)}px ${layout.radius * 3}px ${palette.shadow}`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: video.width,
            height: video.height,
            transformOrigin: "0 0",
            transform: `translate(${crop.tx}px, ${crop.ty}px) scale(${crop.k})`,
          }}
        >
          <OffthreadVideo
            src={staticFile(video.src)}
            trimBefore={Math.round(video.start * fps)}
            trimAfter={Math.max(Math.round(video.start * fps) + 1, Math.round(video.end * fps))}
            muted
            style={{ position: "absolute", left: 0, top: 0, width: video.width, height: video.height }}
          />
          <BlurLayer regions={demo.blur} t={t} strength={Math.round(18 * unit)} />
          <CursorLayer track={track} clicks={demo.clicks} t={t} size={POINTER_AT_1080 * unit * demo.cursorSize} showPointer={demo.cursorEnabled} />
        </div>
      </div>
      <StepLabel labels={demo.labels} t={t} place={layout.label} />
    </AbsoluteFill>
  );
};
