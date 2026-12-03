// Title card with the logo. Derived from the hook of the PHP explainer and the name chip.

import React from "react";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { Logo } from "../components/Logo";
import { useEnter } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type TitleSceneProps = SceneProps<"title">;

const TitleBody: React.FC<TitleSceneProps> = ({ kicker, title, subtitle }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const logo = useEnter(0, 0.6);
  const titleIn = useEnter(0, 0.6);
  const bar = useEnter(0.35, 0.7);
  const subtitleIn = useEnter(0.8, 0.6);

  return (
    <Content gap={0}>
      <div style={{ opacity: logo, transform: `scale(${0.9 + logo * 0.1})`, marginBottom: 80 }}>
        <Logo height={116} maxWidth={content.width} />
      </div>
      {kicker ? (
        <div
          style={{
            opacity: titleIn,
            fontSize: 32,
            fontWeight: 700,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: palette.accent,
            marginBottom: 26,
          }}
        >
          {kicker}
        </div>
      ) : null}
      <div
        style={{
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * 30}px)`,
          fontSize: sizeFor(title, [
            [24, 92],
            [44, 80],
            [70, 66],
          ]),
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: "-0.02em",
          color: palette.text,
          maxWidth: content.width,
        }}
      >
        {title}
      </div>
      <div style={{ marginTop: 40, width: 180 * bar, height: 8, borderRadius: 4, background: palette.accent }} />
      {subtitle ? (
        <div
          style={{
            marginTop: 40,
            opacity: subtitleIn,
            transform: `translateY(${(1 - subtitleIn) * 20}px)`,
            fontSize: sizeFor(subtitle, [
              [32, 56],
              [60, 46],
              [90, 40],
            ]),
            fontWeight: 700,
            lineHeight: 1.2,
            color: palette.accent,
            maxWidth: content.width,
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </Content>
  );
};

export const TitleScene: React.FC<TitleSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <TitleBody {...props} />
  </SceneFrame>
);
