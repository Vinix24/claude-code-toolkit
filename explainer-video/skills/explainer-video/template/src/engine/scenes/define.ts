// The contract for a custom scene, for a story that the fixed scene types cannot tell.
//
// A custom scene lives in src/scenes/custom/<Name>.tsx (outside the engine, so updates
// never touch it) and is registered in src/scenes/custom/index.ts. Its props are checked
// with its own zod schema before rendering. Like every other scene it takes colours, font
// and logo only from useTheme(), positions from useLayout() and its clock from useSceneClock().

import type React from "react";
import type { z } from "zod";

export type CustomSceneProps = Record<string, unknown>;

export type CustomSceneDefinition = {
  schema: z.ZodType<CustomSceneProps>;
  Component: React.FC<{ props: CustomSceneProps }>;
};

export type CustomSceneRegistry = Record<string, CustomSceneDefinition>;

export const defineCustomScene = <S extends z.ZodType<CustomSceneProps>>(
  schema: S,
  Component: React.FC<{ props: z.output<S> }>,
): CustomSceneDefinition => ({
  schema,
  Component: Component as React.FC<{ props: CustomSceneProps }>,
});
