import type { SceneInput } from "../model/storyboard.mjs";
import type { SceneFrameProps } from "../components/Content";

export type FixedSceneType = Exclude<SceneInput["type"], "custom">;

/**
 * Props of a scene component: the fields of that scene type in a storyboard (without type,
 * duration and variant), plus variant and background. The same component renders a
 * storyboard scene and a scene placed by hand in your own composition.
 */
export type SceneProps<T extends FixedSceneType> = Omit<Extract<SceneInput, { type: T }>, "type" | "duration" | "variant"> &
  SceneFrameProps;
