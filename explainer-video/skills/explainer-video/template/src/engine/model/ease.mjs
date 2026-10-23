// Easing curves for the screen demo maths. Plain JavaScript without dependencies, so the
// zoom and cursor models run in Node, in the bundle and in tests alike. The curves match
// CSS cubic-bezier(x1, y1, x2, y2).

/**
 * A cubic Bézier easing function, solved for x with Newton's method and bisection as a
 * fallback, the way browsers do it.
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @returns {(t: number) => number}
 */
export const cubicBezier = (x1, y1, x2, y2) => {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (/** @type {number} */ u) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (/** @type {number} */ u) => ((ay * u + by) * u + cy) * u;
  const slopeX = (/** @type {number} */ u) => (3 * ax * u + 2 * bx) * u + cx;
  const solve = (/** @type {number} */ x) => {
    let u = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(u) - x;
      if (Math.abs(error) < 1e-7) {
        return u;
      }
      const slope = slopeX(u);
      if (Math.abs(slope) < 1e-6) {
        break;
      }
      u -= error / slope;
    }
    let lo = 0;
    let hi = 1;
    u = x;
    for (let i = 0; i < 40; i++) {
      const value = sampleX(u);
      if (Math.abs(value - x) < 1e-7) {
        return u;
      }
      if (value < x) {
        lo = u;
      } else {
        hi = u;
      }
      u = (lo + hi) / 2;
    }
    return u;
  };
  return (t) => {
    if (t <= 0) {
      return 0;
    }
    if (t >= 1) {
      return 1;
    }
    return sampleY(solve(t));
  };
};

/** Camera moves: an unhurried start and a long, soft landing. */
export const cameraEase = cubicBezier(0.45, 0, 0.2, 1);

/** Cursor moves: accelerates and decelerates like a hand. */
export const cursorEase = cubicBezier(0.42, 0, 0.3, 1);

/**
 * Clamps a number into a range.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
