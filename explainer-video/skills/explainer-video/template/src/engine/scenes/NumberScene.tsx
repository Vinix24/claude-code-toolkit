// One big number that counts up. Derived from BigCounter.

import React from "react";
import { spring, useVideoConfig } from "remotion";
import { useLayout, useTheme } from "../brand/theme";
import { Content, SceneFrame, sizeFor } from "../components/Content";
import { ramp, out } from "../components/motion";
import { useEnter, useSceneClock } from "../components/SceneShell";
import type { SceneProps } from "./types";

export type NumberSceneProps = SceneProps<"number">;

const COUNT_START = 0.35;
const COUNT_SECONDS = 1.3;

const NumberBody: React.FC<NumberSceneProps> = ({ title, value, decimals = 0, prefix, suffix, label }) => {
  const { palette, lang } = useTheme();
  const { content } = useLayout();
  const { fps } = useVideoConfig();
  const { t, first } = useSceneClock();
  const titleIn = useEnter(0, 0.5);
  const pop = first ? 1 : spring({ frame: t * fps - 4, fps, config: { damping: 12, mass: 0.6 } });
  const progress = ramp(t, COUNT_START, COUNT_START + COUNT_SECONDS, 0, 1, out);
  const format = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const shown = format.format(value * progress);
  const finalText = `${prefix ?? ""}${format.format(value)}${suffix ?? ""}`;
  const numberSize = sizeFor(finalText, [
    [4, 220],
    [7, 172],
    [10, 132],
    [99, 104],
  ]);
  const labelIn = useEnter(COUNT_START + COUNT_SECONDS * 0.6, 0.5);
  const affix: React.CSSProperties = { color: palette.text, letterSpacing: "-0.01em", whiteSpace: "pre" };

  return (
    <Content gap={52}>
      {title ? (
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
      ) : null}
      <div
        style={{
          transform: `scale(${pop})`,
          opacity: Math.min(1, pop * 1.4),
          background: palette.surface,
          border: `6px solid ${palette.accent}`,
          borderRadius: 32,
          padding: "44px 64px",
          boxShadow: `0 24px 70px ${palette.glow}`,
          maxWidth: content.width,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            fontSize: numberSize,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: "-0.04em",
            color: palette.accent,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {prefix ? <span style={{ ...affix, fontSize: numberSize * 0.6, marginRight: /\s$/.test(prefix) ? 0 : "0.12em" }}>{prefix}</span> : null}
          {shown}
          {suffix ? <span style={{ ...affix, fontSize: numberSize * 0.5, marginLeft: /^\s/.test(suffix) ? 0 : "0.22em" }}>{suffix}</span> : null}
        </div>
        {label ? (
          <div
            style={{
              marginTop: 18,
              opacity: labelIn,
              fontSize: sizeFor(label, [
                [28, 44],
                [60, 36],
              ]),
              fontWeight: 700,
              lineHeight: 1.2,
              color: palette.text,
            }}
          >
            {label}
          </div>
        ) : null}
      </div>
    </Content>
  );
};

export const NumberScene: React.FC<NumberSceneProps> = (props) => (
  <SceneFrame variant={props.variant} background={props.background}>
    <NumberBody {...props} />
  </SceneFrame>
);
