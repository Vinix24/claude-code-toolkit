// One short statement that pulses. Derived from PulseText.

import React from "react";
import { spring, useVideoConfig } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type StatementSceneProps = SceneProps<"statement">;

const StatementBody: React.FC<StatementSceneProps> = ({ text, sub }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const { fps } = useVideoConfig();
  const { t, first } = useSceneClock();
  const pop = first ? 1 : spring({ frame: t * fps, fps, config: { damping: 9, mass: 0.5 } });
  const pulse = 1 + Math.sin(t * 7.5) * 0.02;
  const glow = 0.5 + Math.abs(Math.sin(t * 3.6)) * 0.5;
  const subIn = useEnter(0.8, 0.6);
  const size = sizeFor(text, [
    [10, 164],
    [20, 118],
    [36, 92],
    [60, 74],
  ]);

  return (
    <Content gap={52}>
      <div
        style={{
          transform: `scale(${pop * pulse})`,
          fontSize: size,
          fontWeight: 900,
          lineHeight: 1.05,
          letterSpacing: "-0.03em",
          color: palette.accent,
          textShadow: `0 0 ${24 + glow * 36}px ${palette.glow}`,
          maxWidth: content.width,
        }}
      >
        {text}
      </div>
      {sub ? (
        <div
          style={{
            opacity: subIn,
            transform: `translateY(${(1 - subIn) * 18}px)`,
            fontSize: sizeFor(sub, [
              [40, 46],
              [90, 38],
            ]),
            fontWeight: 600,
            lineHeight: 1.25,
            color: palette.text,
            maxWidth: content.width,
          }}
        >
          {sub}
        </div>
      ) : null}
    </Content>
  );
};

export const StatementScene: React.FC<StatementSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <StatementBody {...props} />
  </SceneFrame>
);
