import React, { useCallback } from "react";
import { Composition, Folder } from "remotion";
import { FORMATS, FORMAT_NAMES } from "../model/formats.mjs";
import type { CustomSceneRegistry } from "../scenes/define";
import { Explainer, type ExplainerProps } from "./Explainer";
import { makeExplainerMetadata } from "./metadata";

/**
 * The storyboard compositions explainer-4x5 and explainer-9x16. Put this in your Root and
 * pass your custom scene registry.
 */
export const ExplainerCompositions: React.FC<{ customScenes: CustomSceneRegistry }> = ({ customScenes }) => {
  const Component = useCallback(
    (props: ExplainerProps) => <Explainer {...props} customScenes={customScenes} />,
    [customScenes],
  );
  const calculateMetadata = makeExplainerMetadata(customScenes);
  return (
    <Folder name="explainer">
      {FORMAT_NAMES.map((format) => (
        <Composition
          key={format}
          id={`explainer-${format}`}
          component={Component}
          width={FORMATS[format].width}
          height={FORMATS[format].height}
          calculateMetadata={calculateMetadata}
        />
      ))}
    </Folder>
  );
};
