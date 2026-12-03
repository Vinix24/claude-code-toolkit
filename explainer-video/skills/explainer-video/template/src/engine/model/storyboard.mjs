// The schema for a storyboard: one JSON file per video, four to six scenes built from
// fixed scene types. A custom scene is allowed when the story needs one.

import { z } from "zod";
import { looksLikeUrl } from "./url.mjs";
import { DEFAULT_FPS, SUPPORTED_FPS } from "./formats.mjs";
import { MAX_SCENE_SECONDS, MAX_TOTAL_SECONDS, MIN_SCENE_SECONDS, MIN_TOTAL_SECONDS, totalFrames } from "./timeline.mjs";

/**
 * @param {string} what
 * @param {number} max
 */
const text = (what, max) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? `${what} is missing` : `${what} must be text`) })
    .trim()
    .min(1, { error: `${what} is empty` })
    .max(max, { error: `${what} is longer than ${max} characters and will not fit on screen` });

/** Optional per scene: render it on the light variant of the brand ("paper"). */
const variant = z.enum(["default", "light"], { error: 'variant is "default" or "light"' }).optional();

const duration = z
  .number({ error: "duration must be a number of seconds" })
  .min(MIN_SCENE_SECONDS, { error: `a scene lasts at least ${MIN_SCENE_SECONDS} seconds` })
  .max(MAX_SCENE_SECONDS, { error: `a scene lasts at most ${MAX_SCENE_SECONDS} seconds` });

const titleScene = z
  .object({
    type: z.literal("title"),
    duration,
    variant,
    kicker: text("kicker", 40).optional(),
    title: text("title", 70),
    subtitle: text("subtitle", 90).optional(),
  })
  .strict();

const numberScene = z
  .object({
    type: z.literal("number"),
    duration,
    variant,
    title: text("title", 70).optional(),
    value: z
      .number({ error: "value must be a number" })
      .refine(Number.isFinite, { error: "value must be a finite number" })
      .refine((v) => Math.abs(v) < 1e9, { error: "value must be below one billion" }),
    decimals: z.number().int().min(0).max(2).default(0),
    prefix: text("prefix", 6).optional(),
    suffix: text("suffix", 10).optional(),
    label: text("label", 60).optional(),
  })
  .strict();

const barsScene = z
  .object({
    type: z.literal("bars"),
    duration,
    variant,
    title: text("title", 70),
    unit: text("unit", 6).optional(),
    bars: z
      .array(
        z
          .object({
            label: text("bar label", 20),
            value: z.number({ error: "bar value must be a number" }).min(0, { error: "bar values are zero or more" }),
          })
          .strict(),
      )
      .min(2, { error: "a bar comparison needs two to four bars" })
      .max(4, { error: "a bar comparison needs two to four bars" }),
    highlight: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((s) => s.bars.some((b) => b.value > 0), { error: "at least one bar must be above zero" })
  .refine((s) => s.highlight === undefined || s.highlight < s.bars.length, {
    error: "highlight is the index of a bar, starting at 0",
    path: ["highlight"],
  });

const checklistScene = z
  .object({
    type: z.literal("checklist"),
    duration,
    variant,
    title: text("title", 60),
    items: z
      .array(text("checklist item", 64))
      .min(2, { error: "a checklist has two to five items" })
      .max(5, { error: "a checklist has two to five items" }),
  })
  .strict()
  .refine((s) => s.duration >= 1.5 + s.items.length * 0.8, {
    error: "a checklist needs about 0.8 seconds per item plus 1.5 seconds; make the scene longer",
    path: ["duration"],
  });

const column = z
  .object({
    label: text("column label", 24),
    points: z
      .array(text("point", 50))
      .min(1, { error: "a column has one to four points" })
      .max(4, { error: "a column has one to four points" }),
  })
  .strict();

const beforeAfterScene = z
  .object({
    type: z.literal("before-after"),
    duration,
    variant,
    title: text("title", 60).optional(),
    before: column,
    after: column,
  })
  .strict();

const statementScene = z
  .object({
    type: z.literal("statement"),
    duration,
    variant,
    text: text("text", 60),
    sub: text("sub", 90).optional(),
  })
  .strict();

const closingScene = z
  .object({
    type: z.literal("closing"),
    duration,
    variant,
    text: text("text", 80),
    url: text("url", 60).refine(looksLikeUrl, {
      error: "url must be a web address such as github.com/owner/repo or example.com",
    }),
  })
  .strict();

const customScene = z
  .object({
    type: z.literal("custom"),
    duration,
    variant,
    component: z
      .string()
      .regex(/^[A-Z][A-Za-z0-9]{1,40}$/, { error: "component is the name of a custom scene, such as LockerScene" }),
    props: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export const SCENE_TYPES = /** @type {const} */ ([
  "title",
  "number",
  "bars",
  "checklist",
  "before-after",
  "statement",
  "closing",
  "custom",
]);

export const sceneSchema = z.discriminatedUnion(
  "type",
  [titleScene, numberScene, barsScene, checklistScene, beforeAfterScene, statementScene, closingScene, customScene],
  { error: `scene type must be one of: ${SCENE_TYPES.join(", ")}` },
);

export const storyboardSchema = z
  .object({
    title: text("storyboard title", 100),
    label: text("label", 40).optional(),
    fps: z
      .literal(SUPPORTED_FPS, { error: `fps is ${SUPPORTED_FPS.join(" or ")}` })
      .default(DEFAULT_FPS),
    captionBand: z.boolean().optional(),
    lang: z
      .string()
      .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: 'lang is a language tag such as "nl" or "en-GB"' })
      .default("en"),
    scenes: z
      .array(sceneSchema)
      .min(4, { error: "a storyboard has four to six scenes" })
      .max(6, { error: "a storyboard has four to six scenes" }),
  })
  .strict()
  .superRefine((story, ctx) => {
    const seconds = totalFrames(story.scenes, story.fps) / story.fps;
    if (seconds < MIN_TOTAL_SECONDS || seconds > MAX_TOTAL_SECONDS) {
      ctx.addIssue({
        code: "custom",
        path: ["scenes"],
        message: `the scenes add up to ${seconds.toFixed(1)} seconds; an explainer runs ${MIN_TOTAL_SECONDS} to ${MAX_TOTAL_SECONDS} seconds`,
      });
    }
  });

/** @typedef {z.infer<typeof storyboardSchema>} Storyboard */
/** @typedef {z.infer<typeof sceneSchema>} Scene */
/** @typedef {Scene["type"]} SceneType */
/** @typedef {z.input<typeof sceneSchema>} SceneInput */
/** @typedef {z.input<typeof storyboardSchema>} StoryboardInput */
