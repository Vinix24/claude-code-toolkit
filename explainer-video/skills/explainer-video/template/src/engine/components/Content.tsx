import React from "react";
import { AbsoluteFill } from "remotion";
import type { VariantName } from "../model/palette.mjs";
import { VariantScope, useLayout } from "../brand/theme";
import { Backdrop } from "./Backdrop";

/** The content column of a scene: inside the safe zone, clear of the chrome and the caption band. */
export const Content: React.FC<{ children: React.ReactNode; gap?: number; align?: "center" | "stretch" }> = ({
  children,
  gap = 48,
  align = "center",
}) => {
  const layout = useLayout();
  const { content } = layout;
  return (
    <AbsoluteFill
      style={{
        top: content.top,
        left: content.left,
        width: content.width,
        height: content.height,
        display: "flex",
        flexDirection: "column",
        alignItems: align,
        justifyContent: "center",
        gap,
        textAlign: "center",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export type SceneFrameProps = {
  /** Render the scene in another brand variant, such as "light" (paper). */
  variant?: VariantName;
  /** Paint the variant's background behind the scene. Off by default, so a scene can sit over video. */
  background?: boolean;
};

/** Applies the variant and, when asked, the background. Every scene is wrapped in it. */
export const SceneFrame: React.FC<SceneFrameProps & { children: React.ReactNode }> = ({ variant, background, children }) => (
  <VariantScope variant={variant}>
    {background ? <Backdrop /> : null}
    {children}
  </VariantScope>
);

/** Picks a font size by text length: the first step whose length limit fits. */
export const sizeFor = (text: string, steps: readonly (readonly [number, number])[]): number => {
  for (const [maxLength, size] of steps) {
    if (text.length <= maxLength) {
      return size;
    }
  }
  return steps[steps.length - 1][1];
};
