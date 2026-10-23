// The demo's own cursor and the click ripples, drawn in recording pixels inside the zoomed
// layer, so they move and scale with the recording. Colours come from the brand: the
// pointer is filled with the background colour and outlined in the text colour, which reads
// on light and dark screens alike; the ripple uses the accent.

import React from "react";
import { useTheme } from "../brand/theme";
import { cursorAt, pressAt, ripplesAt, type CursorTrack } from "../model/cursor.mjs";

/** The pointer, tip at (0, 0), in a 24 unit box. */
const POINTER = "M1.5 1.5 L1.5 19.2 L6.2 14.9 L9.4 22 L12.7 20.5 L9.6 13.6 L15.8 13.6 Z";

export const CursorLayer: React.FC<{
  track: CursorTrack;
  clicks: readonly { t: number; x: number; y: number }[];
  /** Recording seconds. */
  t: number;
  /** Height of the pointer in recording pixels. */
  size: number;
  showPointer: boolean;
}> = ({ track, clicks, t, size, showPointer }) => {
  const { palette } = useTheme();
  const at = showPointer ? cursorAt(track, t) : null;
  const press = pressAt(clicks, t);
  const ripples = ripplesAt(clicks, t);
  const unit = size / 24;
  return (
    <>
      {ripples.map((ripple, i) => {
        const radius = unit * (6 + ripple.progress * 30);
        const fade = 1 - ripple.progress;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: ripple.x - radius,
              top: ripple.y - radius,
              width: radius * 2,
              height: radius * 2,
              borderRadius: "50%",
              border: `${Math.max(1, unit * 3 * fade)}px solid ${palette.accent}`,
              background: palette.accentSoft,
              opacity: fade,
              boxSizing: "border-box",
            }}
          />
        );
      })}
      {at ? (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          style={{
            position: "absolute",
            left: at.x - unit * 1.5,
            top: at.y - unit * 1.5,
            overflow: "visible",
            transformOrigin: `${unit * 1.5}px ${unit * 1.5}px`,
            transform: `scale(${1 - press * 0.16})`,
            filter: `drop-shadow(0 ${unit * 1.2}px ${unit * 1.6}px ${palette.shadow})`,
          }}
        >
          <path d={POINTER} fill={palette.background} stroke={palette.text} strokeWidth={1.6} strokeLinejoin="round" />
        </svg>
      ) : null}
    </>
  );
};
