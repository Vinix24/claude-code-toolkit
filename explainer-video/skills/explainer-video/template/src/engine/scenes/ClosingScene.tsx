// Closing card: the logo, one line and the URL broken up as github(.)com/...
// Derived from UrlPill.

import React from "react";
import { spring, useVideoConfig } from "remotion";
import { breakUrl } from "../model/url.mjs";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { Logo } from "../components/Logo";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type ClosingSceneProps = SceneProps<"closing">;

const ClosingBody: React.FC<ClosingSceneProps> = ({ text, url }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const { fps } = useVideoConfig();
  const { t, first } = useSceneClock();
  const logo = useEnter(0, 0.6);
  const textIn = useEnter(0.3, 0.6);
  const pill = first ? 1 : spring({ frame: (t - 0.7) * fps, fps, config: { damping: 14, mass: 0.8 } });
  const arrow = Math.sin(t * 6) * 6;
  const shownUrl = breakUrl(url);

  return (
    <Content gap={60}>
      <div style={{ opacity: logo, transform: `scale(${0.9 + logo * 0.1})` }}>
        <Logo height={144} maxWidth={content.width} />
      </div>
      <div
        style={{
          opacity: textIn,
          transform: `translateY(${(1 - textIn) * 20}px)`,
          fontSize: sizeFor(text, [
            [36, 58],
            [80, 48],
          ]),
          fontWeight: 800,
          lineHeight: 1.18,
          color: palette.text,
          maxWidth: content.width,
        }}
      >
        {text}
      </div>
      <div
        style={{
          opacity: Math.min(1, pill * 1.3),
          transform: `translateY(${(1 - pill) * 60}px) scale(${0.75 + pill * 0.25})`,
          background: palette.accent,
          color: palette.onAccent,
          fontSize: sizeFor(shownUrl, [
            [24, 54],
            [36, 42],
            [70, 32],
          ]),
          fontWeight: 800,
          padding: "24px 44px",
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          gap: 18,
          letterSpacing: "-0.01em",
          whiteSpace: "nowrap",
          maxWidth: content.width,
          boxSizing: "border-box",
          boxShadow: `0 18px 60px ${palette.glow}`,
        }}
      >
        <span style={{ display: "inline-block", transform: `translateX(${arrow}px)` }}>→</span>
        {shownUrl}
      </div>
    </Content>
  );
};

export const ClosingScene: React.FC<ClosingSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <ClosingBody {...props} />
  </SceneFrame>
);
