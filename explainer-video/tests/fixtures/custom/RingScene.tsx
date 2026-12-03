// A custom scene used by the tests: a ring that fills to a percentage, with a label.
// It follows the custom scene contract: its own zod schema, colours and font from
// useTheme(), positions from useLayout(), time from useSceneClock().

import React from "react";
import { z } from "zod";
import { Content, defineCustomScene, out, ramp, useEnter, useLayout, useSceneClock, useTheme } from "../../engine";

const schema = z
  .object({
    percent: z.number().min(0).max(100),
    label: z.string().min(1).max(60),
  })
  .strict();

const Ring: React.FC<{ props: z.output<typeof schema> }> = ({ props }) => {
  const { palette } = useTheme();
  const { content } = useLayout();
  const { t } = useSceneClock();
  const fill = ramp(t, 0.3, 1.6, 0, props.percent / 100, out);
  const labelIn = useEnter(0.8, 0.5);
  const size = Math.min(520, content.width * 0.7);
  const stroke = 34;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <Content gap={48}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={palette.line} strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * fill} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 140,
            fontWeight: 900,
            color: palette.accent,
          }}
        >
          {Math.round(fill * 100)}%
        </div>
      </div>
      <div style={{ opacity: labelIn, fontSize: 48, fontWeight: 700, color: palette.text, maxWidth: content.width }}>{props.label}</div>
    </Content>
  );
};

export const RingScene = defineCustomScene(schema, Ring);
