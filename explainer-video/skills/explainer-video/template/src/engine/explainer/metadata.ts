import type { CalculateMetadataFunction } from "remotion";
import { totalFrames } from "../model/timeline.mjs";
import { assertVariants, formatIssues, parseBrand, parseStoryboard, RefusedError } from "../model/validate.mjs";
import { assertBrandAssets } from "../brand/assets";
import type { CustomSceneRegistry } from "../scenes/define";
import type { ExplainerProps } from "./Explainer";

/**
 * calculateMetadata for the explainer: validates brand and storyboard, checks the brand
 * files and custom scenes, and sets fps and duration from the storyboard. A refusal stops
 * the render with the reason.
 */
export const makeExplainerMetadata =
  (customScenes: CustomSceneRegistry): CalculateMetadataFunction<ExplainerProps> =>
  async ({ props, abortSignal }) => {
    const brand = parseBrand(props.brand);
    const storyboard = parseStoryboard(props.storyboard);
    assertVariants(brand, storyboard);
    await assertBrandAssets(brand, abortSignal);

    const scenes = storyboard.scenes.map((scene, i) => {
      if (scene.type !== "custom") {
        return scene;
      }
      const definition = customScenes[scene.component];
      if (!definition) {
        throw new RefusedError("Refused: the storyboard uses an unknown custom scene.", [
          `scenes[${i}].component: "${scene.component}" is not registered in src/scenes/custom/index.ts.`,
        ]);
      }
      const parsed = definition.schema.safeParse(scene.props);
      if (!parsed.success) {
        throw new RefusedError(
          `Refused: the props of custom scene ${scene.component} are invalid.`,
          formatIssues(`scenes[${i}].props`, parsed.error.issues),
        );
      }
      return { ...scene, props: parsed.data };
    });

    return {
      fps: storyboard.fps,
      durationInFrames: totalFrames(scenes, storyboard.fps),
      props: { ...props, brand, storyboard: { ...storyboard, scenes } },
    };
  };
