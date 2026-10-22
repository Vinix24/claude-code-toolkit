// Two columns: how it was and how it is. The second column carries the accent.

import React from "react";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { ramp, out } from "../components/motion";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type BeforeAfterSceneProps = SceneProps<"before-after">;
type ColumnData = BeforeAfterSceneProps["before"];

const Column: React.FC<{ column: ColumnData; progress: number; from: -1 | 1; strong: boolean; width: number; pointSize: number }> = ({
  column,
  progress,
  from,
  strong,
  width,
  pointSize,
}) => {
  const { palette } = useTheme();
  return (
    <div
      style={{
        width,
        boxSizing: "border-box",
        opacity: progress,
        transform: `translateX(${(1 - progress) * 60 * from}px)`,
        background: palette.surface,
        borderRadius: 24,
        border: `4px solid ${strong ? palette.accent : palette.line}`,
        boxShadow: strong ? `0 20px 60px ${palette.glow}` : `0 14px 40px ${palette.shadow}`,
        padding: "32px 28px 36px",
        textAlign: "left",
        alignSelf: "stretch",
      }}
    >
      <div
        style={{
          fontSize: 26,
          fontWeight: 800,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: strong ? palette.accent : palette.muted,
          marginBottom: 26,
        }}
      >
        {column.label}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        {column.points.map((point, i) => (
          <div key={i} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div
              style={{
                width: 14,
                height: 14,
                flexShrink: 0,
                marginTop: pointSize * 0.36,
                borderRadius: 7,
                background: strong ? palette.accent : palette.faint,
              }}
            />
            <div
              style={{
                fontSize: pointSize,
                fontWeight: strong ? 700 : 600,
                lineHeight: 1.22,
                color: strong ? palette.text : palette.muted,
              }}
            >
              {point}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const BeforeAfterBody: React.FC<BeforeAfterSceneProps> = ({ title, before, after }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const { t, duration } = useSceneClock();
  const titleIn = useEnter(0, 0.5);
  const beforeIn = useEnter(0.2, 0.6);
  const afterAt = Math.min(1.4, duration * 0.3);
  const afterIn = ramp(t, afterAt, afterAt + 0.6, 0, 1, out);
  const gap = 36;
  const columnWidth = (content.width - gap) / 2;
  const longest = Math.max(...[...before.points, ...after.points].map((p) => p.length));
  const pointSize = longest > 34 || columnWidth < 430 ? 31 : 35;

  return (
    <Content gap={52}>
      {title ? (
        <div
          style={{
            opacity: titleIn,
            fontSize: sizeFor(title, [
              [30, 56],
              [60, 46],
            ]),
            fontWeight: 800,
            lineHeight: 1.15,
            color: palette.text,
            maxWidth: content.width,
          }}
        >
          {title}
        </div>
      ) : null}
      <div style={{ position: "relative", display: "flex", gap, alignItems: "stretch" }}>
        <Column column={before} progress={beforeIn} from={-1} strong={false} width={columnWidth} pointSize={pointSize} />
        <Column column={after} progress={afterIn} from={1} strong width={columnWidth} pointSize={pointSize} />
        <div
          style={{
            position: "absolute",
            left: columnWidth + gap / 2 - 32,
            top: "50%",
            marginTop: -32,
            width: 64,
            height: 64,
            borderRadius: 32,
            background: palette.accent,
            color: palette.onAccent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 36,
            fontWeight: 900,
            opacity: afterIn,
            transform: `scale(${0.6 + afterIn * 0.4})`,
            boxShadow: `0 10px 30px ${palette.shadow}`,
          }}
        >
          →
        </div>
      </div>
    </Content>
  );
};

export const BeforeAfterScene: React.FC<BeforeAfterSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <BeforeAfterBody {...props} />
  </SceneFrame>
);
