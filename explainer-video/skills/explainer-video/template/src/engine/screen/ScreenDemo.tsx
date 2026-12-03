// A screen demo: the optional brand title card, the recording on its stage with automatic
// zoom, the demo's own cursor and step labels, and the optional closing card.

import React from "react";
import { Sequence, useVideoConfig } from "remotion";
import type { Brand } from "../model/brand.mjs";
import type { ScreenDemoData } from "../model/screen.mjs";
import { screenTimeline } from "../model/screen-props.mjs";
import { BrandProvider } from "../brand/theme";
import { Backdrop } from "../components/Backdrop";
import { SceneShell } from "../components/SceneShell";
import { SafeZoneGuide } from "../layout/SafeZoneGuide";
import { ClosingScene } from "../scenes/ClosingScene";
import { TitleScene } from "../scenes/TitleScene";
import { ScreenStage } from "./ScreenStage";

export type ScreenDemoProps = {
  brand?: Brand;
  demo?: ScreenDemoData;
  /** Development overlay with the safe zone. Never on in a published video. */
  safeZoneGuide?: boolean;
};

export const ScreenDemo: React.FC<ScreenDemoProps> = ({ brand, demo, safeZoneGuide }) => {
  const { fps } = useVideoConfig();
  if (!brand || !demo) {
    throw new Error("The screen demo needs a brand and demo data. Render it with src/engine/cli/screen.mjs.");
  }
  const timeline = screenTimeline(demo, fps);
  return (
    <BrandProvider brand={brand} lang={demo.lang} captionBand={false}>
      <Backdrop />
      {demo.title && timeline.title > 0 ? (
        <Sequence from={0} durationInFrames={timeline.title} name="title card">
          <SceneShell durationInFrames={timeline.title} first>
            <TitleScene {...demo.title} />
          </SceneShell>
        </Sequence>
      ) : null}
      <Sequence from={timeline.title} durationInFrames={timeline.body} name="recording">
        <SceneShell durationInFrames={timeline.body} first={timeline.title === 0} last={timeline.closing === 0}>
          <ScreenStage demo={demo} />
        </SceneShell>
      </Sequence>
      {demo.closing && timeline.closing > 0 ? (
        <Sequence from={timeline.title + timeline.body} durationInFrames={timeline.closing} name="closing card">
          <SceneShell durationInFrames={timeline.closing} last>
            <ClosingScene {...demo.closing} />
          </SceneShell>
        </Sequence>
      ) : null}
      {safeZoneGuide ? <SafeZoneGuide /> : null}
    </BrandProvider>
  );
};
