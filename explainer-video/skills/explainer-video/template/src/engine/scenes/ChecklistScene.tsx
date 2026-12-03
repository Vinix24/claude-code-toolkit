// A list that ticks off one item at a time. Derived from CheckList and the PHP explainer's last scene.

import React from "react";
import { spring, useVideoConfig } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { ramp, out, stagger } from "../components/motion";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type ChecklistSceneProps = SceneProps<"checklist">;

const ChecklistBody: React.FC<ChecklistSceneProps> = ({ title, items }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const { fps } = useVideoConfig();
  const { t, duration } = useSceneClock();
  const titleIn = useEnter(0, 0.5);
  const n = items.length;
  const rowStarts = stagger(n, 0.25, 0.25 + 0.18 * (n - 1));
  const tickStarts = stagger(n, 1.0, Math.max(1.0, duration - 1.1));
  const longest = Math.max(...items.map((i) => i.length));
  const itemSize = longest > 44 ? 34 : 38;

  return (
    <Content gap={52}>
      <div
        style={{
          opacity: titleIn,
          fontSize: sizeFor(title, [
            [30, 58],
            [60, 48],
          ]),
          fontWeight: 800,
          lineHeight: 1.15,
          color: palette.text,
          maxWidth: content.width,
        }}
      >
        {title}
      </div>
      <div style={{ width: content.width, display: "flex", flexDirection: "column", gap: 22, textAlign: "left" }}>
        {items.map((item, i) => {
          const row = ramp(t, rowStarts[i], rowStarts[i] + 0.45, 0, 1, out);
          const checked = t >= tickStarts[i];
          const tick = spring({ frame: (t - tickStarts[i]) * fps, fps, config: { damping: 12, mass: 0.5 } });
          return (
            <div
              key={i}
              style={{
                opacity: row,
                transform: `translateX(${(1 - row) * -40}px)`,
                display: "flex",
                alignItems: "center",
                gap: 26,
                padding: "20px 24px",
                borderRadius: 18,
                background: checked ? palette.accentSoft : palette.surface,
                border: `3px solid ${checked ? palette.accent : palette.line}`,
              }}
            >
              <div
                style={{
                  width: 62,
                  height: 62,
                  flexShrink: 0,
                  borderRadius: 14,
                  background: checked ? palette.accent : palette.line,
                  color: checked ? palette.onAccent : palette.text,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 36,
                  fontWeight: 900,
                  transform: `scale(${checked ? 0.85 + tick * 0.15 : 1})`,
                }}
              >
                {checked ? "✓" : i + 1}
              </div>
              <div style={{ fontSize: itemSize, fontWeight: 600, lineHeight: 1.2, color: palette.text }}>{item}</div>
            </div>
          );
        })}
      </div>
    </Content>
  );
};

export const ChecklistScene: React.FC<ChecklistSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <ChecklistBody {...props} />
  </SceneFrame>
);
