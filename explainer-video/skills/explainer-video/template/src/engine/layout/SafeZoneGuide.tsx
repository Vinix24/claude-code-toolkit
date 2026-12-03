// A development overlay: shades what platform UI covers, outlines the safe rectangle, the
// content area and the caption band, and marks the horizontal centre. Off by default;
// turn it on while designing, never in a video you publish.

import React from "react";
import { AbsoluteFill } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { SAFE_ZONES } from "../model/formats.mjs";

export const SafeZoneGuide: React.FC = () => {
  const { palette } = useTheme();
  const layout = useLayout();
  const { safe, content, width, height, centerX } = layout;
  const band = layout.format ? SAFE_ZONES[layout.format].captionBand : null;
  const shade = palette.accentSoft;
  const edge = `2px dashed ${palette.accent}`;
  const label: React.CSSProperties = {
    position: "absolute",
    fontSize: 20,
    fontWeight: 700,
    color: palette.accent,
    letterSpacing: "0.08em",
  };
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width, height: safe.top, background: shade }} />
      <div style={{ position: "absolute", left: 0, top: safe.bottom, width, height: height - safe.bottom, background: shade }} />
      <div style={{ position: "absolute", left: 0, top: safe.top, width: safe.left, height: safe.bottom - safe.top, background: shade }} />
      <div
        style={{
          position: "absolute",
          left: safe.right,
          top: safe.top,
          width: width - safe.right,
          height: safe.bottom - safe.top,
          background: shade,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: safe.left,
          top: safe.top,
          width: safe.right - safe.left,
          height: safe.bottom - safe.top,
          border: edge,
          boxSizing: "border-box",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: content.left,
          top: content.top,
          width: content.width,
          height: content.height,
          border: `2px solid ${palette.line}`,
          boxSizing: "border-box",
        }}
      />
      {band ? (
        <div
          style={{
            position: "absolute",
            left: safe.left,
            top: band.top,
            width: safe.right - safe.left,
            height: band.bottom - band.top,
            background: palette.accentSoft,
            borderTop: edge,
            borderBottom: `4px solid ${palette.accent}`,
            boxSizing: "border-box",
          }}
        >
          <div style={{ ...label, left: 12, top: 8 }}>CAPTION BAND</div>
        </div>
      ) : null}
      <div style={{ position: "absolute", left: centerX - 1, top: 0, width: 2, height, background: palette.accent, opacity: 0.6 }} />
      <div style={{ ...label, left: centerX + 10, top: safe.top + 10 }}>x {centerX}</div>
    </AbsoluteFill>
  );
};
