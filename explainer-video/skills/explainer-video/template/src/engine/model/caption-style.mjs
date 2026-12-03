// How captions look and where they sit, from brand.json > captions. Everything has a
// default, so a brand without a captions block gets the accent box in the caption band.

import { contrast } from "./color.mjs";

/** @typedef {import("./brand.mjs").Brand} Brand */
/** @typedef {import("./palette.mjs").Palette} Palette */
/** @typedef {import("./formats.mjs").SafeZone} SafeZone */
/** @typedef {"9x16" | "4x5" | "16x9"} CaptionFormat */
/** @typedef {"box" | "color" | "underline" | "none"} HighlightStyle */
/** @typedef {"bottom" | "middle" | "top"} CaptionPosition */

/**
 * @typedef {object} CaptionStyle
 * @property {{style: HighlightStyle, color: string, textColor: string, radius: number, thickness: number}} highlight
 * @property {string} color  Words on video that are not the active one, and the name line.
 * @property {number} weight
 * @property {boolean} uppercase
 * @property {number} scale
 * @property {CaptionPosition} position
 * @property {number} offsetY
 * @property {number | undefined} maxWordsPerPage
 */

export const CAPTION_DEFAULTS = Object.freeze({ weight: 800, radius: 12, thickness: 8, scale: 1, position: "bottom", offsetY: 0 });

/**
 * A setting that is one value for every format, or an object with a value per format.
 * @template T
 * @param {T | Partial<Record<CaptionFormat, T>> | undefined} setting
 * @param {CaptionFormat | null} format
 * @returns {T | undefined}
 */
export const forFormat = (setting, format) => {
  if (setting === undefined || setting === null) {
    return undefined;
  }
  if (typeof setting === "object") {
    return format ? /** @type {Partial<Record<CaptionFormat, T>>} */ (setting)[format] : undefined;
  }
  return setting;
};

/**
 * The caption style of a brand for one format.
 * @param {Pick<Brand, "captions">} brand
 * @param {Palette} palette  the default palette of the brand
 * @param {CaptionFormat | null} format
 * @returns {CaptionStyle}
 */
export const resolveCaptionStyle = (brand, palette, format) => {
  const c = brand.captions ?? {};
  const h = c.highlight;
  const style = h?.style ?? "box";
  const color = h?.color ?? palette.accent;
  /** Text on a box: the given colour, the brand's onAccent for the accent, or whichever of text and background reads best. */
  const onBox = () => {
    if (h?.color === undefined) {
      return palette.onAccent;
    }
    return contrast(color, palette.background) >= contrast(color, palette.text) ? palette.background : palette.text;
  };
  const base = c.color ?? palette.text;
  const textColor = h?.textColor ?? (style === "box" ? onBox() : style === "color" ? color : base);
  return {
    highlight: {
      style,
      color,
      textColor,
      radius: h?.radius ?? CAPTION_DEFAULTS.radius,
      thickness: h?.thickness ?? CAPTION_DEFAULTS.thickness,
    },
    color: base,
    weight: c.weight ?? CAPTION_DEFAULTS.weight,
    uppercase: c.uppercase ?? false,
    scale: forFormat(c.scale, format) ?? CAPTION_DEFAULTS.scale,
    position: forFormat(c.position, format) ?? /** @type {CaptionPosition} */ (CAPTION_DEFAULTS.position),
    offsetY: forFormat(c.offsetY, format) ?? CAPTION_DEFAULTS.offsetY,
    maxWordsPerPage: forFormat(c.maxWordsPerPage, format),
  };
};

/**
 * The band captions sit in. "bottom" is the format's caption band, "middle" centres the band
 * on the safe rectangle, "top" puts it under the top of the safe rectangle. offsetY moves it
 * down (positive) or up (negative), in pixels.
 * @param {Pick<SafeZone, "safe" | "captionBand">} zone
 * @param {CaptionPosition} position
 * @param {number} [offsetY]
 * @returns {{top: number, bottom: number}}
 */
export const captionBandAt = (zone, position, offsetY = 0) => {
  const size = zone.captionBand.bottom - zone.captionBand.top;
  let top = zone.captionBand.top;
  if (position === "middle") {
    top = Math.round((zone.safe.top + zone.safe.bottom - size) / 2);
  } else if (position === "top") {
    top = zone.safe.top + Math.round(size * 0.4);
  }
  return { top: top + offsetY, bottom: top + size + offsetY };
};
