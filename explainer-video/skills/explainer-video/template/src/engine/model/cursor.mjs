// The demo's own cursor, drawn from the logged mouse positions instead of the operating
// system's cursor. The log is reduced to moves between resting points and clicks; each move
// follows the simplified path of the real one with rounded corners, eased like a hand, and
// arrives exactly when the real cursor did. So the cursor is smooth and still lands on every click in time.
//
// Plain JavaScript without dependencies, so it runs in Node, in the bundle and in tests.

import { cursorEase } from "./ease.mjs";

export const CURSOR_DEFAULTS = Object.freeze({
  /** A step shorter than this many pixels counts as standing still. */
  restDistance: 2.5,
  /** Standing still at least this long is a resting point. */
  restTime: 0.12,
  /** How far the simplified path may stray from the logged one, in pixels. */
  tolerance: 6,
  /** Seconds a click ripple lasts. */
  rippleSeconds: 0.55,
});

/**
 * @typedef {object} CursorSample
 * @property {number} t  recording seconds
 * @property {number} x  recording pixels
 * @property {number} y
 */

/**
 * @typedef {object} CursorSegment
 * @property {number} from   start time
 * @property {number} to     end time
 * @property {{x: number, y: number}[]} path  one point when the cursor rests, the simplified path when it moves
 * @property {number[]} lengths  cumulative length along the path
 */

/**
 * @typedef {object} CursorTrack
 * @property {CursorSegment[]} segments
 */

const distance = (/** @type {{x: number, y: number}} */ a, /** @type {{x: number, y: number}} */ b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Ramer-Douglas-Peucker simplification that keeps the end points.
 * @param {{x: number, y: number}[]} points
 * @param {number} tolerance
 * @returns {{x: number, y: number}[]}
 */
export const simplifyPath = (points, tolerance) => {
  if (points.length <= 2) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }
  const keep = new Array(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = /** @type {[number, number]} */ (stack.pop());
    const a = points[first];
    const b = points[last];
    const length = distance(a, b);
    let worst = -1;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const p = points[i];
      const off =
        length === 0 ? distance(p, a) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length;
      if (off > worst) {
        worst = off;
        index = i;
      }
    }
    if (worst > tolerance && index !== -1) {
      keep[index] = true;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]).map((p) => ({ x: p.x, y: p.y }));
};

const cumulative = (/** @type {{x: number, y: number}[]} */ path) => {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1] + distance(path[i - 1], path[i]));
  }
  return lengths;
};

/**
 * The cursor track from the logged samples and clicks. Clicks are resting points even when
 * they are brief, so the cursor is exactly on the click point at the click.
 * @param {readonly CursorSample[]} samples
 * @param {readonly CursorSample[]} [clicks]
 * @param {Partial<typeof CURSOR_DEFAULTS>} [overrides]
 * @returns {CursorTrack}
 */
export const buildCursorTrack = (samples, clicks = [], overrides = {}) => {
  const o = { ...CURSOR_DEFAULTS, ...overrides };
  const all = /** @type {(CursorSample & {click?: boolean})[]} */ ([...samples, ...clicks.map((c) => ({ ...c, click: true }))]);
  const points = all
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.t - b.t || (a.click ? 1 : 0) - (b.click ? 1 : 0));
  if (points.length === 0) {
    return { segments: [] };
  }

  // Anchors: the first and last sample, every click, and both ends of every rest.
  const anchors = new Set([0, points.length - 1]);
  let runStart = -1;
  for (let i = 1; i <= points.length; i++) {
    const still = i < points.length && distance(points[i], points[i - 1]) < o.restDistance;
    if (still && runStart === -1) {
      runStart = i - 1;
    } else if (!still && runStart !== -1) {
      if (points[i - 1].t - points[runStart].t >= o.restTime) {
        anchors.add(runStart);
        anchors.add(i - 1);
      }
      runStart = -1;
    }
    if (i < points.length && points[i].click) {
      anchors.add(i);
    }
  }
  const order = [...anchors].sort((a, b) => a - b);

  /** @type {CursorSegment[]} */
  const segments = [];
  for (let j = 0; j < order.length - 1; j++) {
    const a = order[j];
    const b = order[j + 1];
    const from = points[a].t;
    const to = points[b].t;
    const stretch = points.slice(a, b + 1);
    const moved = stretch.some((p) => distance(p, points[a]) >= o.restDistance);
    const path = moved ? roundCorners(simplifyPath(stretch, o.tolerance)) : [{ x: points[a].x, y: points[a].y }];
    if (to > from) {
      segments.push({ from, to, path, lengths: cumulative(path) });
    }
  }
  if (segments.length === 0) {
    const p = points[points.length - 1];
    segments.push({ from: p.t, to: p.t, path: [{ x: p.x, y: p.y }], lengths: [0] });
  }
  return { segments };
};

/**
 * Rounds the corners of a path by cutting each corner three times (Chaikin), keeping both
 * ends. Positions are then read by distance along it, so speed and direction both change
 * gradually.
 * @param {{x: number, y: number}[]} path
 * @param {number} [rounds]
 */
export const roundCorners = (path, rounds = 3) => {
  let points = path;
  for (let r = 0; r < rounds && points.length > 2; r++) {
    const next = [points[0]];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (i > 0) {
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      }
      if (i < points.length - 2) {
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
    }
    next.push(points[points.length - 1]);
    points = next;
  }
  return points;
};

/**
 * Where the cursor is at a moment, or null when the track is empty. Before the first sample
 * the cursor waits at its first position; after the last it stays at the last one.
 * @param {CursorTrack} track
 * @param {number} t
 * @returns {{x: number, y: number} | null}
 */
export const cursorAt = (track, t) => {
  const { segments } = track;
  if (segments.length === 0) {
    return null;
  }
  if (t <= segments[0].from) {
    return { ...segments[0].path[0] };
  }
  const segment = segments.find((s) => t < s.to) ?? segments[segments.length - 1];
  const { path, lengths } = segment;
  if (t >= segment.to || path.length === 1) {
    return { ...path[t >= segment.to ? path.length - 1 : 0] };
  }
  const total = lengths[lengths.length - 1];
  if (total === 0) {
    return { ...path[0] };
  }
  const along = cursorEase((t - segment.from) / (segment.to - segment.from)) * total;
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < along) {
    i++;
  }
  const span = lengths[i] - lengths[i - 1];
  const u = span > 0 ? (along - lengths[i - 1]) / span : 1;
  const a = path[i - 1];
  const b = path[i];
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
};

/**
 * Click ripples that are visible at a moment, each with its progress from 0 to 1.
 * @param {readonly {t: number, x: number, y: number}[]} clicks
 * @param {number} t
 * @param {number} [seconds]
 */
export const ripplesAt = (clicks, t, seconds = CURSOR_DEFAULTS.rippleSeconds) =>
  clicks.filter((c) => t >= c.t && t < c.t + seconds).map((c) => ({ x: c.x, y: c.y, progress: (t - c.t) / seconds }));

/**
 * How far the cursor is pressed in: 1 at a click, easing back to 0 over a short moment.
 * @param {readonly {t: number}[]} clicks
 * @param {number} t
 */
export const pressAt = (clicks, t) => {
  let press = 0;
  for (const c of clicks) {
    const d = t - c.t;
    if (d >= -0.06 && d < 0) {
      press = Math.max(press, 1 + d / 0.06);
    } else if (d >= 0 && d < 0.2) {
      press = Math.max(press, 1 - d / 0.2);
    }
  }
  return press;
};
