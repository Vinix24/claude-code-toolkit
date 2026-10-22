import { Easing, interpolate } from "remotion";

export const inOut = Easing.bezier(0.65, 0, 0.35, 1);
export const out = Easing.bezier(0.16, 1, 0.3, 1);
export const overshoot = Easing.bezier(0.34, 1.56, 0.64, 1);

/** A value from `from` to `to` while t runs from a to b, clamped on both sides. */
export const ramp = (
  t: number,
  a: number,
  b: number,
  from = 0,
  to = 1,
  easing: (n: number) => number = inOut,
) =>
  interpolate(t, [a, b], [from, to], {
    easing,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** 0 to 1 to 0: in between a and a + fadeIn, out between b - fadeOut and b. */
export const span = (t: number, a: number, b: number, fadeIn = 0.25, fadeOut = 0.2) =>
  Math.min(ramp(t, a, a + fadeIn, 0, 1, out), ramp(t, b - fadeOut, b, 1, 0, inOut));

/**
 * Spreads `count` start times evenly over the window from `start` to `end` (seconds),
 * so a list fits any scene length.
 */
export const stagger = (count: number, start: number, end: number) =>
  Array.from({ length: count }, (_, i) => (count <= 1 ? start : start + ((end - start) * i) / (count - 1)));
