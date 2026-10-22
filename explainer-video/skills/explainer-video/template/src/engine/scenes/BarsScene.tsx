// Two to four bars that grow one after another. Derived from BarCompare.

import React from "react";
import { spring, useVideoConfig } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { stagger } from "../components/motion";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type BarsSceneProps = SceneProps<"bars">;

const BarsBody: React.FC<BarsSceneProps> = ({ title, unit, bars, highlight }) => {
  const { palette, lang } = useTheme();
  const { content } = useLayout();
  const { fps } = useVideoConfig();
  const { t, duration } = useSceneClock();
  const titleIn = useEnter(0, 0.5);
  const cardIn = useEnter(0.15, 0.5);

  const max = Math.max(...bars.map((b) => b.value));
  const marked = highlight ?? bars.length - 1;
  const starts = stagger(bars.length, 0.45, Math.min(0.45 + 0.7 * (bars.length - 1), duration * 0.45));
  const plotHeight = Math.max(220, Math.min(560, content.height - 400));
  const gap = 36;
  const barWidth = Math.min(210, (content.width - 96 - gap * (bars.length - 1)) / bars.length);
  const decimals = bars.some((b) => !Number.isInteger(b.value)) ? 1 : 0;
  const format = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  return (
    <Content gap={40}>
      <div
        style={{
          opacity: titleIn,
          fontSize: sizeFor(title, [
            [36, 54],
            [70, 44],
          ]),
          fontWeight: 700,
          lineHeight: 1.2,
          color: palette.text,
          maxWidth: content.width,
        }}
      >
        {title}
      </div>
      <div
        style={{
          opacity: cardIn,
          width: content.width,
          boxSizing: "border-box",
          background: palette.surface,
          borderRadius: 24,
          padding: "92px 48px 28px",
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-end",
          gap,
          boxShadow: `0 18px 50px ${palette.shadow}`,
        }}
      >
        {bars.map((bar, i) => {
          const grow = spring({ frame: (t - starts[i]) * fps, fps, config: { damping: 18, mass: 1.1 } });
          const isMarked = i === marked;
          const height = max > 0 ? (bar.value / max) * plotHeight * grow : 0;
          return (
            <div key={i} style={{ width: barWidth, display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div
                style={{
                  height: plotHeight,
                  width: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-end",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    marginBottom: 14,
                    opacity: Math.min(1, grow * 1.5),
                    fontSize: barWidth < 170 ? 52 : 62,
                    fontWeight: 900,
                    lineHeight: 1,
                    color: isMarked ? palette.accent : palette.text,
                    whiteSpace: "nowrap",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {format.format(bar.value * grow)}
                  {unit ? <span style={{ fontSize: "0.5em", marginLeft: 4 }}>{unit}</span> : null}
                </div>
                <div
                  style={{
                    width: "100%",
                    height,
                    background: isMarked ? palette.accent : palette.faint,
                    borderRadius: "16px 16px 0 0",
                    boxShadow: isMarked ? `0 10px 34px ${palette.glow}` : "none",
                  }}
                />
              </div>
              <div
                style={{
                  marginTop: 16,
                  minHeight: 72,
                  fontSize: 30,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  color: isMarked ? palette.text : palette.muted,
                }}
              >
                {bar.label}
              </div>
            </div>
          );
        })}
      </div>
    </Content>
  );
};

export const BarsScene: React.FC<BarsSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <BarsBody {...props} />
  </SceneFrame>
);
