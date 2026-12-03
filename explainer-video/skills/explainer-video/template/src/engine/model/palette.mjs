// Turns the colours in brand.json into every tone the scenes use, per variant.
// This file and color.mjs are the only places where colours are computed. Components and
// scenes take their colours from the palette, never from literals.

import { alpha, contrast, luminance, mix } from "./color.mjs";

/** @type {[number, number, number]} */
const LIGHT = [255, 255, 255];
/** @type {[number, number, number]} */
const DARK = [0, 0, 0];

/**
 * @typedef {object} ColorSet
 * @property {string} background
 * @property {string} [accent]
 * @property {string} [surface]
 * @property {string} [text]
 * @property {string} [muted]
 * @property {string} [onAccent]
 */

/**
 * @typedef {object} Palette
 * @property {string} background  Page colour.
 * @property {string} surface     Cards and panels.
 * @property {string} accent      Highlights, numbers, ticks, the active caption word.
 * @property {string} text        Headline and body text.
 * @property {string} muted       Secondary text.
 * @property {string} onAccent    Text on an accent fill.
 * @property {string} faint       Inactive marks and tertiary text.
 * @property {string} line        Borders and dividers.
 * @property {string} accentSoft  Accent wash behind a highlighted element.
 * @property {string} glow        Accent glow for shadows.
 * @property {string} shadow      Neutral drop shadow colour.
 * @property {string} backdrop    Second background tone for the soft radial gradient.
 * @property {boolean} dark       Whether the background is dark.
 * @property {string[]} derived   Names of the colours that were not given and were computed.
 */

/** @typedef {"default" | "light"} VariantName */

/**
 * @param {ColorSet & {accent: string}} colors
 * @returns {Palette}
 */
export const resolvePalette = (colors) => {
  const { background, accent } = colors;
  const dark = luminance(background) < 0.4;
  /** @type {string[]} */
  const derived = [];
  const pick = (/** @type {string | undefined} */ given, /** @type {string} */ name, /** @type {() => string} */ compute) => {
    if (given !== undefined) {
      return given;
    }
    derived.push(name);
    return compute();
  };
  const text = pick(colors.text, "text", () => (dark ? mix(background, LIGHT, 0.94) : mix(background, DARK, 0.86)));
  const surface = pick(colors.surface, "surface", () => mix(background, text, dark ? 0.1 : 0.06));
  const muted = pick(colors.muted, "muted", () => mix(background, text, 0.74));
  const onAccent = pick(colors.onAccent, "onAccent", () =>
    contrast(accent, background) >= contrast(accent, text) ? background : text,
  );
  const shadowBase = mix(background, DARK, dark ? 0.85 : 0.2);
  return {
    background,
    surface,
    accent,
    text,
    muted,
    onAccent,
    faint: alpha(text, 0.42),
    line: alpha(text, 0.18),
    accentSoft: alpha(accent, 0.16),
    glow: alpha(accent, 0.34),
    shadow: alpha(dark ? shadowBase : text, dark ? 0.5 : 0.16),
    backdrop: mix(background, accent, dark ? 0.14 : 0.07),
    dark,
    derived,
  };
};

/**
 * The palettes of a brand: always "default", and "light" when brand.json has variants.light.
 * The light variant inherits accent and onAccent from the main colours unless it sets them.
 * @param {{colors: ColorSet & {accent: string}, variants?: {light?: ColorSet}}} brand
 * @returns {{default: Palette, light?: Palette}}
 */
export const resolvePalettes = (brand) => {
  const main = resolvePalette(brand.colors);
  const lightColors = brand.variants?.light;
  if (!lightColors) {
    return { default: main };
  }
  const light = resolvePalette({
    ...lightColors,
    accent: lightColors.accent ?? brand.colors.accent,
    onAccent: lightColors.onAccent ?? (lightColors.accent === undefined ? brand.colors.onAccent : undefined),
  });
  return { default: main, light };
};

/**
 * The CSS shadow under caption words on video. From brand.json, or derived from the background.
 * @param {{colors: {background: string}, captions?: {faceShadow?: string}}} brand
 */
export const faceShadow = (brand) =>
  brand.captions?.faceShadow ?? `0 3px 12px ${alpha(mix(brand.colors.background, DARK, 0.6), 0.6)}`;

/**
 * Contrast problems worth telling the user about. Never a refusal: the user decides.
 * @param {Palette} p
 * @param {string} [variant]
 * @returns {string[]}
 */
export const contrastWarnings = (p, variant = "default") => {
  /** @type {string[]} */
  const warnings = [];
  const prefix = variant === "default" ? "" : `${variant} variant, `;
  const check = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ min, /** @type {string} */ what) => {
    const ratio = contrast(a, b);
    if (ratio < min) {
      warnings.push(`${prefix}${what}: contrast ${ratio.toFixed(1)}:1, below ${min}:1`);
    }
  };
  check(p.text, p.background, 4.5, "text on background");
  check(p.text, p.surface, 4.5, "text on surface");
  check(p.muted, p.background, 3, "muted text on background");
  check(p.accent, p.background, 3, "accent on background (big numbers, bars, URL pill)");
  check(p.onAccent, p.accent, 4.5, "text on accent (active caption word, URL pill)");
  return warnings;
};
