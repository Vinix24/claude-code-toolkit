// Schemas for the recordings workflow (experimental, not yet run end-to-end on real
// recordings). job.json is written by the skill or the user; edit.json is computed by
// `recordings edit` and is what the Recording composition renders.

import { z } from "zod";
import { DEFAULT_FPS, SUPPORTED_FPS } from "./formats.mjs";
import { CUT_DEFAULTS } from "./cut.mjs";
import { looksLikeUrl } from "./url.mjs";

/**
 * @param {string} what
 * @param {number} max
 */
const text = (what, max) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? `${what} is missing` : `${what} must be text`) })
    .trim()
    .min(1, { error: `${what} is empty` })
    .max(max, { error: `${what} is longer than ${max} characters` });

const fps = z.literal(SUPPORTED_FPS, { error: `fps is ${SUPPORTED_FPS.join(" or ")}` }).default(DEFAULT_FPS);

export const titleCard = z
  .object({
    kicker: text("title.kicker", 40).optional(),
    title: text("title.title", 70),
    subtitle: text("title.subtitle", 90).optional(),
  })
  .strict();

export const closingCard = z
  .object({
    text: text("closing.text", 80),
    url: text("closing.url", 60).refine(looksLikeUrl, { error: "closing.url must be a web address such as example.com" }),
  })
  .strict();

const cardSeconds = z.number().min(1.5).max(8);

export const jobSchema = z
  .object({
    title: titleCard,
    closing: closingCard,
    clips: z
      .array(
        z
          .object({
            file: z
              .string()
              .min(1)
              .refine((p) => !p.split(/[\\/]/).includes(".."), { error: "a clip file must stay inside the job folder" }),
            cut: z.boolean().default(true),
          })
          .strict(),
      )
      .min(1, { error: "a job needs at least one clip" })
      .max(30),
    fps,
    language: z
      .string()
      .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: 'language is a tag such as "nl" or "en"' })
      .optional(),
    captions: z.boolean().default(true),
    maxWordsPerPage: z.number().int().min(1).max(8).optional(),
    fillers: z.array(z.string().min(1)).optional(),
    cutOptions: z
      .object({
        pad: z.number().min(0).max(1).default(CUT_DEFAULTS.pad),
        endPad: z.number().min(0).max(2).default(CUT_DEFAULTS.endPad),
        mergeGap: z.number().min(0).max(2).default(CUT_DEFAULTS.mergeGap),
      })
      .strict()
      .default(CUT_DEFAULTS),
    fit: z.enum(["cover", "contain"]).default("cover"),
    titleSeconds: cardSeconds.default(3),
    closingSeconds: cardSeconds.default(4),
  })
  .strict();

const caption = z
  .object({
    text: z.string(),
    startMs: z.number().min(0),
    endMs: z.number().min(0),
    timestampMs: z.number().nullable(),
    confidence: z.number().nullable(),
  })
  .strict();

export const editSchema = z
  .object({
    fps,
    fit: z.enum(["cover", "contain"]),
    title: titleCard,
    titleSeconds: cardSeconds,
    closing: closingCard,
    closingSeconds: cardSeconds,
    maxWordsPerPage: z.number().int().min(1).max(8).optional(),
    clips: z
      .array(
        z
          .object({
            src: z.string().min(1),
            duration: z.number().positive(),
            segments: z.array(z.object({ start: z.number().min(0), end: z.number().min(0) }).strict()).min(1),
          })
          .strict(),
      )
      .min(1),
    captions: z.array(caption),
  })
  .strict();

/** @typedef {z.infer<typeof jobSchema>} Job */
/** @typedef {z.infer<typeof editSchema>} Edit */
