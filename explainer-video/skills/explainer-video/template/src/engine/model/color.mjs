// Colour arithmetic on brand colours. Plain JavaScript so that both the Remotion bundle
// and the Node scripts (scripts/video.mjs check) use the same code.

/** @typedef {[number, number, number]} Rgb */

/**
 * "#0A2463" or "#0a2" to [10, 36, 99].
 * @param {string} hex
 * @returns {Rgb}
 */
export const parseHex = (hex) => {
  const body = hex.trim().replace(/^#/, "");
  const full = body.length === 3 ? body.split("").map((c) => c + c).join("") : body;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Not a hex colour: ${hex}`);
  }
  return /** @type {Rgb} */ ([0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)));
};

/**
 * @param {Rgb} rgb
 * @returns {string}
 */
export const toHex = (rgb) =>
  "#" +
  rgb
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

/**
 * Upper-case six-digit form of a hex colour.
 * @param {string} hex
 */
export const normalizeHex = (hex) => toHex(parseHex(hex));

/**
 * @param {string | Rgb} c
 * @returns {Rgb}
 */
const rgbOf = (c) => (typeof c === "string" ? parseHex(c) : c);

/**
 * Moves colour a towards colour b by t (0 keeps a, 1 gives b).
 * @param {string | Rgb} a
 * @param {string | Rgb} b
 * @param {number} t
 */
export const mix = (a, b, t) => {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return toHex(/** @type {Rgb} */ ([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t)));
};

/**
 * A brand colour with transparency, as a CSS colour.
 * @param {string} hex
 * @param {number} a opacity from 0 to 1
 */
export const alpha = (hex, a) => {
  const [r, g, b] = parseHex(hex);
  const o = Math.max(0, Math.min(1, a));
  return `rgba(${r}, ${g}, ${b}, ${Number(o.toFixed(3))})`;
};

/**
 * Relative luminance as defined by WCAG 2.
 * @param {string | Rgb} c
 */
export const luminance = (c) => {
  const lin = rgbOf(c).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
};

/**
 * WCAG contrast ratio between two colours, from 1 to 21.
 * @param {string | Rgb} a
 * @param {string | Rgb} b
 */
export const contrast = (a, b) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
