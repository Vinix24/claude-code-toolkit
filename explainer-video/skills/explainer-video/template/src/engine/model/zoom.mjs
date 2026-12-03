// Automatic zoom for screen demos: the camera eases in on each click target shortly before
// the click, holds while the action happens, and eases out again. Targets that follow each
// other closely are chained: the camera pans from one to the next at zoom instead of going
// out and in. A target without zoom (a hover, or a step with "zoom": false) still steers
// the camera, which matters in 4:5 and 9:16 where only part of the recording is in view.
//
// Plain JavaScript without dependencies, so it runs in Node, in the bundle and in tests.

import { cameraEase, clamp } from "./ease.mjs";
import { fitScale } from "./reframe.mjs";

/**
 * Seconds and factors of the zoom. `lead` is how long before the action the zoom is full,
 * `easeIn` and `easeOut` how long the moves in and out take, `hold` how long the zoom stays
 * after the action ends, `pan` how long a pan between targets takes, `chainGap` the largest
 * gap between one zoom-out and the next zoom-in that is chained into a pan, and `margin` the
 * share of the window a target box may fill.
 * @typedef {object} ZoomOptions
 * @property {number} scale
 * @property {number} minScale
 * @property {number} maxScale
 * @property {number} lead
 * @property {number} easeIn
 * @property {number} hold
 * @property {number} easeOut
 * @property {number} pan
 * @property {number} chainGap
 * @property {number} margin
 */

/** @type {Readonly<ZoomOptions>} */
export const ZOOM_DEFAULTS = Object.freeze({
  scale: 1.6,
  minScale: 1.15,
  maxScale: 2.5,
  lead: 0.3,
  easeIn: 0.7,
  hold: 0.9,
  easeOut: 0.8,
  pan: 0.9,
  chainGap: 0.4,
  margin: 0.85,
});

/**
 * @typedef {object} ZoomTarget
 * @property {number} t       the moment of the action, in recording seconds
 * @property {number} [until] when the action ends, for example when typing stops; default t
 * @property {number} x       centre of the target in recording pixels
 * @property {number} y
 * @property {{x: number, y: number, width: number, height: number} | null} [box]  the target element
 * @property {{x: number, y: number} | null} [point]  where the click landed
 * @property {boolean} [zoom]  false: only steer the camera, do not zoom; default true
 * @property {number} [scale]  zoom wanted for this target; default the format's scale
 * @property {number} [hold]   seconds the zoom stays after the action; default the option
 */

/**
 * @typedef {object} ZoomKeyframe
 * @property {number} t
 * @property {number} scale
 * @property {number} x
 * @property {number} y
 */

/**
 * The part of the recording in view at a scale, in recording pixels.
 * @param {{source: {width: number, height: number}, stage: {width: number, height: number}}} view
 * @param {number} scale
 */
const windowAt = (view, scale) => {
  const base = Math.max(view.stage.width / view.source.width, view.stage.height / view.source.height);
  return { width: view.stage.width / (base * scale), height: view.stage.height / (base * scale) };
};

/**
 * Where to look to show a target box: its centre when it fits in the window, else its start
 * (left, top: where text begins), but never so far that the click point leaves the window.
 * @param {ZoomTarget} target
 * @param {{source: {width: number, height: number}, stage: {width: number, height: number}}} view
 * @param {number} scale
 */
const frameBox = (target, view, scale) => {
  const box = target.box;
  if (!box) {
    return { x: target.x, y: target.y };
  }
  const win = windowAt(view, scale);
  const axis = (/** @type {number} */ start, /** @type {number} */ size, /** @type {number} */ centre, /** @type {number | undefined} */ point, /** @type {number} */ span) => {
    const pad = span * 0.03;
    const at = size <= span - 2 * pad ? centre : start - pad + span / 2;
    return point === undefined ? at : clamp(at, point - span / 2 + pad, point + span / 2 - pad);
  };
  return {
    x: axis(box.x, box.width, target.x, target.point?.x, win.width),
    y: axis(box.y, box.height, target.y, target.point?.y, win.height),
  };
};

/**
 * How the camera frames one target. The wanted scale is limited so the target box fits in
 * the window. A box too large for that, such as a wide text field, is framed around the
 * click point instead, which is where the action is. Without zoom, or without a point to
 * fall back on, the scale is 1 and the target only steers the camera; a box wider than the
 * window is then shown from its start.
 * @param {ZoomTarget} target
 * @param {{source: {width: number, height: number}, stage: {width: number, height: number}}} view
 * @param {ZoomOptions} options
 * @returns {{scale: number, x: number, y: number}}
 */
export const targetPlan = (target, view, options) => {
  const wanted = target.zoom === false ? 1 : clamp(target.scale ?? options.scale, 1, options.maxScale);
  if (wanted < options.minScale) {
    return { scale: 1, ...frameBox(target, view, 1) };
  }
  const fits = fitScale(view.source, view.stage, target.box, options.margin);
  if (fits >= options.minScale) {
    const scale = Math.min(wanted, fits);
    return { scale, ...frameBox(target, view, scale) };
  }
  if (target.point) {
    return { scale: wanted, x: target.point.x, y: target.point.y };
  }
  return { scale: 1, ...frameBox(target, view, 1) };
};

/**
 * Keyframes for a list of zoom targets. Between keyframes the zoom is eased; before the
 * first and after the last it holds. Times may lie outside the recording.
 * @param {readonly ZoomTarget[]} targets
 * @param {{source: {width: number, height: number}, stage: {width: number, height: number}}} view
 * @param {Partial<ZoomOptions>} [overrides]
 * @returns {ZoomKeyframe[]}
 */
export const zoomKeyframes = (targets, view, overrides = {}) => {
  const o = { ...ZOOM_DEFAULTS, ...overrides };
  const spans = [...targets]
    .filter((target) => Number.isFinite(target.t) && Number.isFinite(target.x) && Number.isFinite(target.y))
    .sort((a, b) => a.t - b.t)
    .map((target) => {
      const plan = targetPlan(target, view, o);
      const end = Math.max(target.t, target.until ?? target.t);
      const fullFrom = target.t - o.lead;
      const fullUntil = end + (target.hold ?? o.hold);
      return { target: plan, scale: plan.scale, inStart: fullFrom - o.easeIn, fullFrom, fullUntil, outEnd: fullUntil + o.easeOut, at: target.t };
    });

  /** @type {(typeof spans)[]} */
  const groups = [];
  for (const span of spans) {
    const group = groups[groups.length - 1];
    if (group && span.inStart < group[group.length - 1].outEnd + o.chainGap) {
      group.push(span);
    } else {
      groups.push([span]);
    }
  }

  /** @type {ZoomKeyframe[]} */
  const keyframes = [];
  const push = (/** @type {number} */ t, /** @type {number} */ scale, /** @type {{x: number, y: number}} */ at) => {
    const last = keyframes[keyframes.length - 1];
    keyframes.push({ t: last ? Math.max(t, last.t) : t, scale, x: at.x, y: at.y });
  };

  groups.forEach((group, g) => {
    const first = group[0];
    if (g > 0) {
      const previous = groups[g - 1][groups[g - 1].length - 1];
      push(Math.max(previous.outEnd, first.inStart - o.pan), 1, previous.target);
    }
    push(first.inStart, 1, first.target);
    push(first.fullFrom, first.scale, first.target);
    for (let i = 1; i < group.length; i++) {
      const previous = group[i - 1];
      const current = group[i];
      const panEnd = current.fullFrom;
      const shortest = Math.min(o.pan, 0.3);
      const earliest = previous.at + 0.15;
      let panStart = Math.max(Math.min(previous.fullUntil, panEnd - o.pan), earliest);
      if (panEnd - panStart < shortest) {
        panStart = Math.max(earliest, panEnd - shortest);
      }
      push(Math.min(panStart, panEnd), previous.scale, previous.target);
      push(panEnd, current.scale, current.target);
    }
    const last = group[group.length - 1];
    push(last.fullUntil, last.scale, last.target);
    push(last.outEnd, 1, last.target);
  });
  return keyframes;
};

/**
 * The zoom at a moment: scale and focus point. Scale is eased in log space, so zooming in
 * and out feel equally fast. Without keyframes the scale is 1 and the focus is null.
 * @param {readonly ZoomKeyframe[]} keyframes
 * @param {number} t
 * @returns {{scale: number, x: number | null, y: number | null}}
 */
export const zoomAt = (keyframes, t) => {
  if (keyframes.length === 0) {
    return { scale: 1, x: null, y: null };
  }
  if (t <= keyframes[0].t) {
    const k = keyframes[0];
    return { scale: k.scale, x: k.x, y: k.y };
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (t < b.t) {
      const p = b.t > a.t ? cameraEase((t - a.t) / (b.t - a.t)) : 1;
      return {
        scale: Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * p),
        x: a.x + (b.x - a.x) * p,
        y: a.y + (b.y - a.y) * p,
      };
    }
  }
  const k = keyframes[keyframes.length - 1];
  return { scale: k.scale, x: k.x, y: k.y };
};
