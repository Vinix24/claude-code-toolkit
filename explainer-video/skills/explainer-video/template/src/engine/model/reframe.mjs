// Where a screen recording sits in each format, and which part of it is visible.
//
// The recording plays on a "stage": a rounded card on the brand background. 16:9 shows the
// whole recording at rest. 4:5 and 9:16 have a square stage, so they show a window of a
// landscape recording; that window follows the zoom target or the cursor, so the action
// stays in view. Zooming narrows the window further.
//
// Plain JavaScript without dependencies, so it runs in Node, in the bundle and in tests.

import { clamp } from "./ease.mjs";

/**
 * @typedef {object} StageRect
 * @property {number} left
 * @property {number} top
 * @property {number} width
 * @property {number} height
 */

/**
 * @typedef {object} ScreenLayout
 * @property {StageRect} stage   the largest area the stage may use, in frame pixels
 * @property {number} radius     corner radius of the stage
 * @property {{bottom: number, centerX: number, maxWidth: number, fontSize: number}} label  where the step label chip sits; its bottom edge is fixed
 * @property {number} zoomScale  default zoom on a click target in this format
 */

/** @type {Record<import("./formats.mjs").ScreenFormatName, ScreenLayout>} */
export const SCREEN_LAYOUTS = {
  // Inside the 16:9 safe area the label overlays the bottom of the stage.
  "16x9": {
    stage: { left: 64, top: 36, width: 1792, height: 1008 },
    radius: 22,
    label: { bottom: 996, centerX: 960, maxWidth: 1400, fontSize: 40 },
    zoomScale: 1.5,
  },
  // A square stage with the label below it, both inside the 4:5 safe area.
  "4x5": {
    stage: { left: 60, top: 96, width: 960, height: 960 },
    radius: 28,
    label: { bottom: 1190, centerX: 540, maxWidth: 960, fontSize: 40 },
    zoomScale: 1.7,
  },
  // A square stage centred on the 9:16 safe area; the label sits in the caption band.
  "9x16": {
    stage: { left: 40, top: 269, width: 1000, height: 1000 },
    radius: 28,
    label: { bottom: 1200, centerX: 502, maxWidth: 820, fontSize: 44 },
    zoomScale: 1.8,
  },
};

/**
 * The stage for a recording inside the stage area. "cover" fills the area and shows a
 * window of the recording; "contain" shrinks the stage to the recording's shape, so all of
 * it shows at rest. "auto" covers when the recording is at least as wide as the area (a
 * landscape recording in a square stage) and contains a taller one (a phone recording).
 * @param {StageRect} area
 * @param {{width: number, height: number}} source
 * @param {"auto" | "cover" | "contain"} [fit]
 * @returns {StageRect & {fit: "cover" | "contain"}}
 */
export const fitStage = (area, source, fit = "auto") => {
  const sourceAspect = source.width / source.height;
  const areaAspect = area.width / area.height;
  const mode = fit === "auto" ? (sourceAspect >= areaAspect - 1e-6 ? "cover" : "contain") : fit;
  if (mode === "cover" || Math.abs(sourceAspect - areaAspect) < 1e-6) {
    return { ...area, fit: "cover" };
  }
  if (sourceAspect > areaAspect) {
    const height = Math.round(area.width / sourceAspect);
    return { left: area.left, top: area.top + Math.round((area.height - height) / 2), width: area.width, height, fit: "contain" };
  }
  const width = Math.round(area.height * sourceAspect);
  return { left: area.left + Math.round((area.width - width) / 2), top: area.top, width, height: area.height, fit: "contain" };
};

/**
 * @typedef {object} CropWindow
 * @property {number} k        recording pixels to stage pixels
 * @property {number} x        left edge of the visible window, in recording pixels
 * @property {number} y        top edge of the visible window, in recording pixels
 * @property {number} width    width of the visible window, in recording pixels
 * @property {number} height   height of the visible window, in recording pixels
 * @property {number} tx       translation of the recording layer inside the stage, in stage pixels
 * @property {number} ty
 */

/**
 * The visible part of the recording for a zoom scale and a focus point. The base scale
 * covers the stage; the zoom multiplies it. The window is centred on the focus point as far
 * as the edges of the recording allow, so no empty area ever shows.
 * @param {{source: {width: number, height: number}, stage: {width: number, height: number}, scale: number, focus: {x: number, y: number} | null}} input
 * @returns {CropWindow}
 */
export const cropWindow = ({ source, stage, scale, focus }) => {
  const base = Math.max(stage.width / source.width, stage.height / source.height);
  const k = base * Math.max(1, scale);
  const width = stage.width / k;
  const height = stage.height / k;
  const fx = focus ? focus.x : source.width / 2;
  const fy = focus ? focus.y : source.height / 2;
  const cx = width >= source.width ? source.width / 2 : clamp(fx, width / 2, source.width - width / 2);
  const cy = height >= source.height ? source.height / 2 : clamp(fy, height / 2, source.height - height / 2);
  const x = cx - width / 2;
  const y = cy - height / 2;
  return { k, x, y, width, height, tx: -x * k, ty: -y * k };
};

/**
 * The largest zoom at which a target box still fits in the window with a margin around it.
 * @param {{width: number, height: number}} source
 * @param {{width: number, height: number}} stage
 * @param {{width: number, height: number} | null | undefined} box
 * @param {number} margin  share of the window the box may fill, such as 0.85
 */
export const fitScale = (source, stage, box, margin = 0.85) => {
  if (!box || box.width <= 0 || box.height <= 0) {
    return Infinity;
  }
  const base = Math.max(stage.width / source.width, stage.height / source.height);
  const byWidth = (stage.width * margin) / (box.width * base);
  const byHeight = (stage.height * margin) / (box.height * base);
  return Math.min(byWidth, byHeight);
};
