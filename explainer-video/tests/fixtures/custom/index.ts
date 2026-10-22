// The custom scene registry the tests install into a fresh project.

import type { CustomSceneRegistry } from "../../engine";
import { RingScene } from "./RingScene";

export const customScenes: CustomSceneRegistry = { RingScene };
