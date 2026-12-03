// The small brand frame around the middle scenes: logo, optional label and a progress bar
// with one segment per scene. It steps aside for the title and closing cards, which show
// the logo large. It sits inside the safe zone: at the bottom in 4:5, at the top in 9:16.

import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { Logo } from "./Logo";
import { ramp } from "./motion";

export type ChromeSegment = { from: number; durationInFrames: number; hideChrome: boolean };

export const Chrome: React.FC<{ segments: ChromeSegment[]; label?: string }> = ({ segments, label }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = useTheme();
  const layout = useLayout();

  const current =
    segments.find((s) => frame >= s.from && frame < s.from + s.durationInFrames) ?? segments[segments.length - 1];
  const fadeFrames = Math.round(0.4 * fps);
  const visibleNow = current.hideChrome ? 0 : 1;
  const sinceStart = frame - current.from;
  const untilEnd = current.from + current.durationInFrames - frame;
  const index = segments.indexOf(current);
  const previous = segments[index - 1];
  const next = segments[index + 1];
  let opacity = visibleNow;
  if (previous && previous.hideChrome !== current.hideChrome && sinceStart < fadeFrames) {
    opacity = ramp(sinceStart / fadeFrames, 0, 1, previous.hideChrome ? 0 : 1, visibleNow);
  } else if (next && next.hideChrome !== current.hideChrome && untilEnd < fadeFrames) {
    opacity = ramp(1 - untilEnd / fadeFrames, 0, 1, visibleNow, next.hideChrome ? 0 : 1);
  }
  if (opacity <= 0) {
    return null;
  }

  const total = segments.reduce((sum, s) => sum + s.durationInFrames, 0);
  const { chrome } = layout;

  return (
    <AbsoluteFill style={{ opacity, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: chrome.left,
          width: chrome.width,
          top: chrome.top,
          display: "flex",
          flexDirection: chrome.position === "bottom" ? "column" : "column-reverse",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          {segments.map((s, i) => {
            const fill =
              frame >= s.from + s.durationInFrames ? 1 : frame < s.from ? 0 : (frame - s.from) / s.durationInFrames;
            return (
              <div
                key={i}
                style={{
                  flexGrow: s.durationInFrames / total,
                  flexBasis: 0,
                  height: 6,
                  borderRadius: 3,
                  background: palette.line,
                  overflow: "hidden",
                }}
              >
                <div style={{ width: `${fill * 100}%`, height: "100%", background: palette.accent }} />
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 44 }}>
          <Logo height={40} maxWidth={300} />
          {label ? (
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: palette.muted,
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
