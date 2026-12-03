// Blurs rectangles of the recording, for personal data that should not be readable. Drawn
// in recording pixels inside the zoomed layer, so a rectangle stays on its spot when the
// camera moves. Selectors in a web walkthrough are blurred in the page itself while
// recording, so those never reach the recording at all; these rectangles are for the rest.

import React from "react";
import { useTheme } from "../brand/theme";

export type BlurRegion = { x: number; y: number; width: number; height: number; from?: number; to?: number };

/** The regions that are active at a moment, in recording seconds. */
export const activeBlur = (regions: readonly BlurRegion[], t: number) =>
  regions.filter((r) => (r.from === undefined || t >= r.from) && (r.to === undefined || t < r.to));

export const BlurLayer: React.FC<{ regions: readonly BlurRegion[]; t: number; strength: number }> = ({ regions, t, strength }) => {
  const { palette } = useTheme();
  return (
    <>
      {activeBlur(regions, t).map((r, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: r.x,
            top: r.y,
            width: r.width,
            height: r.height,
            borderRadius: Math.min(12, r.height / 4),
            backdropFilter: `blur(${strength}px)`,
            WebkitBackdropFilter: `blur(${strength}px)`,
            background: palette.line,
          }}
        />
      ))}
    </>
  );
};
