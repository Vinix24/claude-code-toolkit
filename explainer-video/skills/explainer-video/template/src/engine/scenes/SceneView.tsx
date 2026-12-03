import React from "react";
import type { Scene } from "../model/storyboard.mjs";
import { VariantScope } from "../brand/theme";
import { Backdrop } from "../components/Backdrop";
import { BarsScene } from "./BarsScene";
import { BeforeAfterScene } from "./BeforeAfterScene";
import { ChecklistScene } from "./ChecklistScene";
import { ClosingScene } from "./ClosingScene";
import type { CustomSceneRegistry } from "./define";
import { NumberScene } from "./NumberScene";
import { StatementScene } from "./StatementScene";
import { TitleScene } from "./TitleScene";

/** Scenes that show the logo large, so the small brand chrome steps aside. */
export const showsLogo = (scene: Scene) => scene.type === "title" || scene.type === "closing";

/**
 * Renders one storyboard scene. A scene on the light variant paints its own background,
 * so a paper card sits on top of the dark backdrop.
 */
export const SceneView: React.FC<{ scene: Scene; customScenes: CustomSceneRegistry }> = ({ scene, customScenes }) => {
  const background = scene.variant === "light";
  switch (scene.type) {
    case "title": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <TitleScene {...props} background={background} />;
    }
    case "number": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <NumberScene {...props} background={background} />;
    }
    case "bars": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <BarsScene {...props} background={background} />;
    }
    case "checklist": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <ChecklistScene {...props} background={background} />;
    }
    case "before-after": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <BeforeAfterScene {...props} background={background} />;
    }
    case "statement": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <StatementScene {...props} background={background} />;
    }
    case "closing": {
      const { type: _type, duration: _duration, ...props } = scene;
      return <ClosingScene {...props} background={background} />;
    }
    case "custom": {
      const definition = customScenes[scene.component];
      if (!definition) {
        throw new Error(`The custom scene "${scene.component}" is not registered in src/scenes/custom/index.ts.`);
      }
      return (
        <VariantScope variant={scene.variant}>
          {background ? <Backdrop /> : null}
          <definition.Component props={scene.props} />
        </VariantScope>
      );
    }
  }
};
