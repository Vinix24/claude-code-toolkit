import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { useTheme } from "../brand/theme";

/** The background of the current variant, with a slow, soft accent glow in one corner. */
export const Backdrop: React.FC = () => {
  const { palette } = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const x = 82 + Math.sin(t * 0.25) * 6;
  const y = 12 + Math.cos(t * 0.2) * 5;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.background,
        backgroundImage: `radial-gradient(circle at ${x}% ${y}%, ${palette.backdrop} 0%, ${palette.background} 58%)`,
      }}
    />
  );
};
