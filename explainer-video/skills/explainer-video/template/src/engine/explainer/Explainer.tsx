import React from "react";
import { Sequence, useVideoConfig } from "remotion";
import type { Brand } from "../model/brand.mjs";
import type { Storyboard } from "../model/storyboard.mjs";
import { buildTimeline } from "../model/timeline.mjs";
import { BrandProvider } from "../brand/theme";
import { Backdrop } from "../components/Backdrop";
import { Chrome } from "../components/Chrome";
import { SceneShell } from "../components/SceneShell";
import { SafeZoneGuide } from "../layout/SafeZoneGuide";
import type { CustomSceneRegistry } from "../scenes/define";
import { SceneView, showsLogo } from "../scenes/SceneView";

/**
 * Input props: brand.json and one storyboard, combined by the CLI. Both are optional in
 * the type because they arrive from outside; calculateMetadata validates them and refuses
 * the render when one is missing or invalid.
 */
export type ExplainerProps = {
  brand?: Brand;
  storyboard?: Storyboard;
  /** Development overlay with the safe zone. Never on in a published video. */
  safeZoneGuide?: boolean;
};

export const Explainer: React.FC<ExplainerProps & { customScenes: CustomSceneRegistry }> = ({
  brand,
  storyboard,
  safeZoneGuide,
  customScenes,
}) => {
  const { fps } = useVideoConfig();
  if (!brand || !storyboard) {
    throw new Error("The explainer needs a brand and a storyboard. Render it with src/engine/cli/video.mjs.");
  }
  const timeline = buildTimeline(storyboard.scenes, fps);
  return (
    <BrandProvider brand={brand} lang={storyboard.lang} captionBand={storyboard.captionBand}>
      <Backdrop />
      {timeline.map((item) => (
        <Sequence key={item.index} from={item.from} durationInFrames={item.durationInFrames} name={`${item.index + 1}. ${item.scene.type}`}>
          <SceneShell durationInFrames={item.durationInFrames} first={item.first} last={item.last}>
            <SceneView scene={item.scene} customScenes={customScenes} />
          </SceneShell>
        </Sequence>
      ))}
      <Chrome
        label={storyboard.label}
        segments={timeline.map((item) => ({
          from: item.from,
          durationInFrames: item.durationInFrames,
          hideChrome: showsLogo(item.scene) || item.scene.variant === "light",
        }))}
      />
      {safeZoneGuide ? <SafeZoneGuide /> : null}
    </BrandProvider>
  );
};
