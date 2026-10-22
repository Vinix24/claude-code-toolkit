// Scene timing for storyboards. Shared by the Remotion bundle (calculateMetadata, the
// Explainer composition) and the CLI (which frame to render as the still of each scene).
// Durations are in seconds, so the same storyboard renders at 30 or 60 fps.

import { DEFAULT_FPS } from "./formats.mjs";

export const MIN_TOTAL_SECONDS = 30;
export const MAX_TOTAL_SECONDS = 60;
export const MIN_SCENE_SECONDS = 2.5;
export const MAX_SCENE_SECONDS = 15;

/** Seconds a scene takes to fade in and to fade out. */
export const ENTER_SECONDS = 0.45;
export const EXIT_SECONDS = 0.35;

/**
 * @param {number} seconds
 * @param {number} fps
 */
export const toFrames = (seconds, fps) => Math.round(seconds * fps);

/**
 * @template {{duration: number}} S
 * @typedef {object} TimelineItem
 * @property {number} index
 * @property {S} scene
 * @property {number} from              first frame of the scene
 * @property {number} durationInFrames
 * @property {boolean} first
 * @property {boolean} last
 */

/**
 * Lays the scenes end to end. The composition lasts exactly the sum of the scene durations.
 * @template {{duration: number}} S
 * @param {readonly S[]} scenes
 * @param {number} [fps]
 * @returns {TimelineItem<S>[]}
 */
export const buildTimeline = (scenes, fps = DEFAULT_FPS) => {
  let from = 0;
  return scenes.map((scene, index) => {
    const durationInFrames = toFrames(scene.duration, fps);
    const item = {
      index,
      scene,
      from,
      durationInFrames,
      first: index === 0,
      last: index === scenes.length - 1,
    };
    from += durationInFrames;
    return item;
  });
};

/**
 * @param {readonly {duration: number}[]} scenes
 * @param {number} [fps]
 */
export const totalFrames = (scenes, fps = DEFAULT_FPS) =>
  scenes.reduce((sum, scene) => sum + toFrames(scene.duration, fps), 0);

/**
 * The frame that shows a scene fully built: after its animations, before it fades out.
 * Used for the check stills.
 * @param {{from: number, durationInFrames: number, last: boolean}} item
 * @param {number} fps
 */
export const settledFrame = (item, fps) =>
  item.from + item.durationInFrames - 1 - (item.last ? 0 : toFrames(EXIT_SECONDS, fps));
