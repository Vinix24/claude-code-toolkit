// The step label: a brand chip with the step number in an accent circle and one short line,
// such as "Choose a template". It sits in the label place of the format, inside the safe
// zone: over the bottom of the stage in 16:9, below the stage in 4:5, in the caption band
// in 9:16. A new label fades in as the previous one fades out.

import React from "react";
import { useVideoConfig } from "remotion";
import { useTheme } from "../brand/theme";
import { sizeFor } from "../components/Content";
import { out, ramp } from "../components/motion";

export type ScreenLabel = { text: string; from: number; to: number; number: number | null };

const IN = 0.3;
const OUT = 0.25;

export const StepLabel: React.FC<{
  labels: readonly ScreenLabel[];
  /** Recording seconds. */
  t: number;
  place: { bottom: number; centerX: number; maxWidth: number; fontSize: number };
}> = ({ labels, t, place }) => {
  const { palette } = useTheme();
  const { height } = useVideoConfig();
  const visible = labels.filter((l) => t >= l.from && t < l.to);
  return (
    <>
      {visible.map((label) => {
        const shown = Math.min(ramp(t, label.from, label.from + IN, 0, 1, out), ramp(t, label.to - OUT, label.to, 1, 0));
        const fontSize = sizeFor(label.text, [
          [26, place.fontSize],
          [42, Math.round(place.fontSize * 0.9)],
          [60, Math.round(place.fontSize * 0.8)],
        ]);
        const badge = Math.round(fontSize * 1.45);
        return (
          <div
            key={`${label.from}-${label.text}`}
            style={{
              position: "absolute",
              left: place.centerX - place.maxWidth / 2,
              width: place.maxWidth,
              bottom: height - place.bottom,
              display: "flex",
              justifyContent: "center",
              opacity: shown,
              transform: `translateY(${(1 - shown) * 18}px)`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: Math.round(fontSize * 0.45),
                maxWidth: place.maxWidth,
                boxSizing: "border-box",
                padding: label.number === null ? `${Math.round(fontSize * 0.42)}px ${Math.round(fontSize * 0.8)}px` : `${Math.round(fontSize * 0.3)}px ${Math.round(fontSize * 0.8)}px ${Math.round(fontSize * 0.3)}px ${Math.round(fontSize * 0.3)}px`,
                borderRadius: Math.round(fontSize * 0.9),
                background: palette.surface,
                color: palette.text,
                boxShadow: `0 ${Math.round(fontSize * 0.35)}px ${fontSize}px ${palette.shadow}`,
                fontSize,
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              {label.number === null ? null : (
                <div
                  style={{
                    flex: "none",
                    width: badge,
                    height: badge,
                    borderRadius: "50%",
                    background: palette.accent,
                    color: palette.onAccent,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: Math.round(fontSize * 0.78),
                    fontWeight: 800,
                  }}
                >
                  {label.number}
                </div>
              )}
              <span>{label.text}</span>
            </div>
          </div>
        );
      })}
    </>
  );
};
