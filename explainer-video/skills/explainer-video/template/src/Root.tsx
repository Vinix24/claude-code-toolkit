// Your compositions. This file is yours: `explainer-video update` never touches it.
// The engine provides the storyboard and recording compositions; add your own below.

import React from "react";
import { Composition, Folder } from "remotion";
import { ExplainerCompositions, FORMATS, RecordingCompositions } from "./engine";
import { customScenes } from "./scenes/custom";
import { SceneOverVideo, calculateSceneOverVideoMetadata } from "./examples/SceneOverVideo";

export const RemotionRoot: React.FC = () => (
  <>
    <ExplainerCompositions customScenes={customScenes} />
    <RecordingCompositions />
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
