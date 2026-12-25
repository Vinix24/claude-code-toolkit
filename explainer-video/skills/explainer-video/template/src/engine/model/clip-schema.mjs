// The schemas of the clips workflow: clip.json, written by the skill or the user, and the
// edit that `clips edit` computes and the Clip composition renders. Every time in clip.json
// is in seconds of the source video.

import { z } from "zod";
import { looksLikeUrl } from "./url.mjs";

const seconds = z.number({ error: "a time is a number of seconds in the source video" }).min(0);

const word = z
  .object({
    word: z.string().min(1).max(60),
    start: seconds,
    end: seconds,
  })
  .strict()
  .refine((w) => w.end > w.start, { error: "a word ends after it starts" });

const correction = z
  .object({
    from: z.number().int().min(0),
    to: z.number().int().min(0).optional(),
    replace: z.array(z.union([z.string().min(1).max(60), word])).max(40),
  })
  .strict();

const range = z
  .object({ from: seconds, to: seconds })
  .strict()
  .refine((r) => r.to > r.from, { error: "a cut ends after it starts" });

const focus = z
  .object({
    from: seconds,
    to: seconds.optional(),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1).optional(),
  })
  .strict();

export const clipSchema = z
  .object({
    source: z
      .string({ error: "clip.json needs a source: the path of the video, absolute or relative to the project" })
      .min(1, { error: "clip.json needs a source: the path of the video, absolute or relative to the project" }),
    start: seconds.optional(),
    end: seconds.optional(),
    cut: z.array(range).max(20).optional(),
    language: z
      .string()
      .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: 'language is a tag such as "nl" or "en"' })
      .optional(),
    model: z.string().min(1).max(60).optional(),
    terms: z.array(z.string().min(1).max(60)).max(60).optional(),
    name: z.string().trim().min(1).max(60, { error: "name is longer than 60 characters" }).optional(),
    otherName: z.string().trim().min(1).max(60, { error: "otherName is longer than 60 characters" }).optional(),
    credit: z.string().trim().min(1).max(80, { error: "credit is longer than 80 characters" }).optional(),
    speaker: z.enum(["left", "right", "any"], { error: 'speaker is "left", "right" or "any"' }).default("any"),
    words: z.array(correction).max(400).optional(),
    focus: z.array(focus).max(200).optional(),
    sceneThreshold: z.number().min(0.05).max(0.9).default(0.3),
    closing: z
      .object({
        text: z.string().trim().min(1).max(80).optional(),
        url: z.string().trim().min(1).max(60).refine(looksLikeUrl, { error: "closing.url must be a web address such as example.com" }).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((c) => c.start === undefined || c.end === undefined || c.end > c.start, { error: "end must be later than start" });

const caption = z
  .object({
    text: z.string(),
    startMs: z.number().min(0),
    endMs: z.number().min(0),
    timestampMs: z.number().nullable(),
    confidence: z.number().nullable(),
  })
  .strict();

const fraction = z.number().min(0).max(1);

/** The edit that `clips edit` writes and the Clip composition renders. */
export const clipDataSchema = z
  .object({
    fps: z.number().int().min(12).max(60),
    durationMs: z.number().positive(),
    src: z.string().min(1),
    source: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }).strict(),
    segments: z.array(z.object({ srcSec: z.number().min(0), fromMs: z.number().min(0), toMs: z.number().positive() }).strict()).min(1),
    freezeMs: z.number().min(0),
    shots: z.array(z.object({ fromMs: z.number().min(0), toMs: z.number().positive(), faceX: fraction, faceY: fraction, speaker: z.boolean() }).strict()).min(1),
    captions: z.array(caption),
    name: z.object({ text: z.string().min(1), fromMs: z.number().min(0), toMs: z.number().positive() }).strict().nullable(),
    otherName: z.object({ text: z.string().min(1), fromMs: z.number().min(0), toMs: z.number().positive() }).strict().nullable().optional(),
    credit: z.string().min(1).nullable(),
    closing: z.object({ text: z.string().optional(), url: z.string().optional() }).strict().nullable(),
    lang: z.string().min(2),
  })
  .strict();

/** @typedef {z.infer<typeof clipSchema>} ClipConfig */
/** @typedef {z.infer<typeof clipDataSchema>} ClipData */
