// The schema for brand.json: the one file that holds everything brand-related.
// Plain JavaScript with zod, so the Node scripts and the Remotion bundle validate the same way.

import { z } from "zod";
import { normalizeHex } from "./color.mjs";

export const SYSTEM_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** @param {string} what */
const hexColor = (what) =>
  z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? `brand.json has no ${what} colour`
          : `the ${what} colour must be a hex colour such as "#14213D"`,
    })
    .regex(HEX, { error: `the ${what} colour must be a hex colour such as "#14213D"` })
    .transform(normalizeHex);

/**
 * A file inside public/, written with forward slashes, for example "brand/logo.svg".
 * @param {string} what       field name in messages, such as "logo"
 * @param {string[]} extensions lower-case, without the dot
 * @param {string} kind       such as "an SVG or PNG file"
 * @param {string} missing    message when the field is absent
 */
export const publicPath = (what, extensions, kind, missing) =>
  z
    .string({
      error: (issue) => (issue.input === undefined ? missing : `${what} must be a path inside public/`),
    })
    .min(1, { error: missing })
    .refine((p) => !p.includes("\\"), { error: `${what} uses forward slashes, for example "brand/logo.svg"` })
    .refine((p) => !p.startsWith("/") && !/^[a-zA-Z]:/.test(p), {
      error: `${what} is relative to public/, for example "brand/logo.svg", not an absolute path`,
    })
    .refine((p) => !p.split("/").includes(".."), { error: `${what} must stay inside public/` })
    .refine((p) => extensions.some((ext) => p.toLowerCase().endsWith(`.${ext}`)), {
      error: `${what} must be ${kind}`,
    });

const fallback = z.string().min(1).max(300).default(SYSTEM_FONT_STACK);

const googleFont = z
  .object({
    source: z.literal("google"),
    family: z
      .string({ error: 'the Google Font needs a family name, such as "Inter"' })
      .min(1, { error: 'the Google Font needs a family name, such as "Inter"' })
      .max(80),
    fallback,
  })
  .strict();

const localFontFile = z
  .object({
    path: publicPath(
      "the font file",
      ["woff2", "woff", "ttf", "otf"],
      "a WOFF2, WOFF, TTF or OTF file",
      "each font file needs a path inside public/, such as \"fonts/Brand.woff2\"",
    ),
    weight: z
      .string()
      .regex(/^[1-9]00( [1-9]00)?$/, { error: 'a font weight is "400", "700" or a range such as "100 900"' })
      .default("400"),
    style: z.enum(["normal", "italic"]).default("normal"),
  })
  .strict();

const localFont = z
  .object({
    source: z.literal("local"),
    family: z.string().min(1).max(80),
    files: z.array(localFontFile).min(1, { error: "a local font needs at least one file" }).max(8),
    fallback,
  })
  .strict();

const font = z.discriminatedUnion("source", [googleFont, localFont], {
  error: (issue) =>
    issue.input === undefined
      ? "brand.json has no font"
      : issue.code === "invalid_union"
        ? 'font.source must be "google" (a Google Font by name) or "local" (a font file in public/)'
        : issue.code === "invalid_type"
          ? 'font is an object such as {"source": "google", "family": "Inter"}'
          : undefined,
});

const colors = z
  .object(
    {
      background: hexColor("background"),
      accent: hexColor("accent"),
      surface: hexColor("surface").optional(),
      text: hexColor("text").optional(),
      muted: hexColor("muted").optional(),
      onAccent: hexColor("onAccent").optional(),
    },
    {
      error: (issue) =>
        issue.code !== "invalid_type"
          ? undefined
          : issue.input === undefined
            ? "brand.json has no colours. Give at least a background and an accent colour"
            : "colors must be an object with background, accent and optionally surface, text, muted and onAccent",
    },
  )
  .strict();

const logoPath = (/** @type {string} */ what, /** @type {string} */ missing) =>
  publicPath(what, ["svg", "png"], "an SVG or PNG file", missing);

const lightVariant = z
  .object({
    background: hexColor("light variant background"),
    text: hexColor("light variant text").optional(),
    surface: hexColor("light variant surface").optional(),
    muted: hexColor("light variant muted").optional(),
    accent: hexColor("light variant accent").optional(),
    onAccent: hexColor("light variant onAccent").optional(),
    logo: logoPath("variants.light.logo", "variants.light.logo needs a path inside public/").optional(),
  })
  .strict();

const CSS_SHADOW = /^[-0-9a-zA-Z.,%#()\s]+$/;

/** The formats a setting can differ in. */
export const CAPTION_FORMATS = /** @type {const} */ (["9x16", "4x5", "16x9"]);

/**
 * One value for every format, or a value per format: 3, or {"9x16": 3, "16x9": 6}.
 * @template {z.ZodType} T
 * @param {T} value
 * @param {string} message  what the value is, for a refusal
 */
const perFormat = (value, message) =>
  z.union([value, z.object({ "9x16": value.optional(), "4x5": value.optional(), "16x9": value.optional() }).strict()], {
    error: `${message}, or such a value per format: {"9x16": ..., "4x5": ..., "16x9": ...}`,
  });

export const HIGHLIGHT_STYLES = /** @type {const} */ (["box", "color", "underline", "none"]);
export const CAPTION_POSITIONS = /** @type {const} */ (["bottom", "middle", "top"]);

const highlight = z
  .object({
    style: z
      .enum(HIGHLIGHT_STYLES, {
        error: 'captions.highlight.style is "box" (a filled box behind the word), "color" (the word in a colour), "underline" or "none"',
      })
      .default("box"),
    color: hexColor("captions.highlight.color").optional(),
    textColor: hexColor("captions.highlight.textColor").optional(),
    radius: z.number().min(0).max(60).default(12),
    thickness: z.number().min(2).max(24).default(8),
  })
  .strict();

const SCALE = "captions.scale is between 0.5 and 1.6";
const POSITION = 'captions.position is "bottom", "middle" or "top"';
const OFFSET = "captions.offsetY is a number of pixels between -600 and 600";
const WORDS = "captions.maxWordsPerPage is a whole number from 1 to 8";

const captions = z
  .object({
    faceShadow: z
      .string()
      .min(1)
      .max(160)
      .regex(CSS_SHADOW, { error: 'captions.faceShadow is a CSS text shadow such as "0 3px 12px rgba(5,13,31,0.6)"' })
      .optional(),
    highlight: highlight.optional(),
    color: hexColor("captions.color").optional(),
    weight: z
      .number()
      .int()
      .min(100)
      .max(900)
      .refine((w) => w % 100 === 0, { error: "captions.weight is a font weight from 100 to 900 in steps of 100" })
      .optional(),
    uppercase: z.boolean().optional(),
    scale: perFormat(z.number({ error: SCALE }).min(0.5, { error: SCALE }).max(1.6, { error: SCALE }), SCALE).optional(),
    position: perFormat(z.enum(CAPTION_POSITIONS, { error: POSITION }), POSITION).optional(),
    offsetY: perFormat(z.number({ error: OFFSET }).min(-600, { error: OFFSET }).max(600, { error: OFFSET }), OFFSET).optional(),
    maxWordsPerPage: perFormat(z.number({ error: WORDS }).int({ error: WORDS }).min(1, { error: WORDS }).max(8, { error: WORDS }), WORDS).optional(),
  })
  .strict();

export const CLIP_FORMATS = /** @type {const} */ (["9x16", "4x5", "16x9"]);

const clips = z
  .object({
    formats: z
      .array(z.enum(CLIP_FORMATS, { error: 'clips.formats holds "9x16", "4x5" and/or "16x9"' }))
      .min(1, { error: "clips.formats needs at least one format" })
      .max(3)
      .optional(),
    nameLine: z.boolean().optional(),
    creditLine: z.boolean().optional(),
    lineScale: z.number().min(0.6, { error: "clips.lineScale is between 0.6 and 2" }).max(2, { error: "clips.lineScale is between 0.6 and 2" }).optional(),
    endCard: z.boolean().optional(),
    endCardSeconds: z.number().min(1.5).max(8).optional(),
  })
  .strict();

export const brandSchema = z
  .object({
    name: z
      .string({ error: "brand.json needs a name, used as the logo's description" })
      .min(1, { error: "brand.json needs a name, used as the logo's description" })
      .max(80),
    logo: logoPath(
      "logo",
      'brand.json has no logo. Put an SVG or PNG under public/ and set "logo" to its path, such as "brand/logo.svg"',
    ),
    colors,
    variants: z.object({ light: lightVariant.optional() }).strict().optional(),
    font,
    captions: captions.optional(),
    clips: clips.optional(),
    website: z.string().url({ error: "website must be a full URL such as https://example.com" }).optional(),
  })
  .strict();

/** @typedef {z.infer<typeof brandSchema>} Brand */
/** @typedef {z.input<typeof brandSchema>} BrandInput */
