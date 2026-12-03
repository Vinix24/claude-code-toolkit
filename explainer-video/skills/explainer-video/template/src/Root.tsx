// Your compositions. This file is yours: `explainer-video update` never touches it.
// The engine provides the storyboard, recording, screen demo and clip compositions; add your own below.

import React from "react";
import { Composition, Folder } from "remotion";
import { ClipCompositions, ExplainerCompositions, FORMATS, RecordingCompositions, ScreenCompositions } from "./engine";
import { customScenes } from "./scenes/custom";
import { SceneOverVideo, calculateSceneOverVideoMetadata } from "./examples/SceneOverVideo";

export const RemotionRoot: React.FC = () => (
  <>
    <ExplainerCompositions customScenes={customScenes} />
    <RecordingCompositions />
    <ScreenCompositions />
    <ClipCompositions />
    <Folder name="examples">
      <Composition
        id="example-scene-over-video"
        component={SceneOverVideo}
        width={FORMATS["9x16"].width}
        height={FORMATS["9x16"].height}
        calculateMetadata={calculateSceneOverVideoMetadata}
      />
    </Folder>
  </>
);
