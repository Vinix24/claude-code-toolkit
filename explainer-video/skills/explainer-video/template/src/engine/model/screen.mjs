// Schemas for screen demos:
// - events.json: what happened during a recording. Written by the web runner and by the
//   desktop recorder in the same shape: steps with their time, the target's box and the
//   click point, the cursor log and the clicks. Times are seconds in the recording,
//   positions are pixels of the recording.
// - demo.json: how the video looks. Optional; written by the skill or the user: title and
//   closing cards, zoom, cursor, labels for desktop recordings, extra blur rectangles, trim.
// - the props of the ScreenDemo composition, built from both by buildScreenDemo().

import { z } from "zod";
import { DEFAULT_FPS, SUPPORTED_FPS } from "./formats.mjs";
import { closingCard, titleCard } from "./recording.mjs";
import { STEP_ACTIONS } from "./walkthrough.mjs";

const seconds = (/** @type {string} */ what) =>
  z.number({ error: `${what} is a number of seconds` }).min(0, { error: `${what} is zero or more seconds` });

const point = z.object({ x: z.number(), y: z.number() }).strict();
const box = z.object({ x: z.number(), y: z.number(), width: z.number().positive(), height: z.number().positive() }).strict();
const sample = z.object({ t: seconds("t"), x: z.number(), y: z.number() }).strict();
const zoomChoice = z.union([z.boolean(), z.number().min(1.1).max(2.5)], { error: "zoom is true, false or a factor from 1.1 to 2.5" });

/** A rectangle in recording pixels that is blurred, for the whole video or from/to seconds. */
export const blurRegionSchema = z
  .object({
    x: z.number(),
    y: z.number(),
    width: z.number().positive({ error: "a blur rectangle has a width above 0" }),
    height: z.number().positive({ error: "a blur rectangle has a height above 0" }),
    from: seconds("from").optional(),
    to: seconds("to").optional(),
  })
  .strict()
  .refine((r) => r.from === undefined || r.to === undefined || r.to > r.from, { error: "a blur rectangle ends after it starts" });

/** A file next to events.json, such as "recording.mp4". */
const localFile = z
  .string()
  .min(1)
  .max(120)
  .refine((p) => !p.includes("/") && !p.includes("\\") && p !== "." && p !== "..", { error: "video is a file name next to events.json, such as recording.mp4" });

export const eventStepSchema = z
  .object({
    index: z.number().int().min(0),
    action: z.enum(STEP_ACTIONS),
    start: seconds("start"),
    t: seconds("t"),
    end: seconds("end"),
    label: z.string().trim().min(1).max(60).optional(),
    box: box.nullable().optional(),
    point: point.nullable().optional(),
    zoom: zoomChoice.optional(),
    navigated: z.boolean().optional(),
  })
  .strict()
  .refine((s) => s.start <= s.t + 1e-6 && s.t <= s.end + 1e-6, { error: "a step's times run start <= t <= end" });

export const eventsSchema = z
  .object({
    version: z.literal(1, { error: "version is 1" }),
    source: z.enum(["web", "desktop"], { error: 'source is "web" or "desktop"' }),
    video: localFile,
    width: z.number().int().min(16).max(8192),
    height: z.number().int().min(16).max(8192),
    duration: z.number().positive({ error: "duration is the length of the recording in seconds" }),
    start: seconds("start"),
    end: seconds("end"),
    cursor: z.array(sample).max(200000).default([]),
    clicks: z.array(sample).max(5000).default([]),
    steps: z.array(eventStepSchema).max(500).default([]),
    blur: z.array(blurRegionSchema).max(100).default([]),
    capture: z.record(z.string(), z.unknown()).optional(),
    recordedAt: z.string().max(40).optional(),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (e.end <= e.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "end comes after start" });
    }
    if (e.end > e.duration + 0.25) {
      ctx.addIssue({ code: "custom", path: ["end"], message: `end (${e.end}) is past the end of the recording (${e.duration} s)` });
    }
    for (const field of /** @type {const} */ (["cursor", "clicks"])) {
      for (let i = 1; i < e[field].length; i++) {
        if (e[field][i].t < e[field][i - 1].t) {
          ctx.addIssue({ code: "custom", path: [field, i, "t"], message: `${field} are in time order` });
          break;
        }
      }
    }
    const inside = (/** @type {{x: number, y: number}} */ p) => p.x >= -2 && p.y >= -2 && p.x <= e.width + 2 && p.y <= e.height + 2;
    e.clicks.forEach((c, i) => {
      if (!inside(c)) {
        ctx.addIssue({ code: "custom", path: ["clicks", i], message: `a click lies outside the ${e.width}x${e.height} recording` });
      }
    });
    e.steps.forEach((s, i) => {
      if (s.point && !inside(s.point)) {
        ctx.addIssue({ code: "custom", path: ["steps", i, "point"], message: `the click point lies outside the ${e.width}x${e.height} recording` });
      }
    });
  });

const tag = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { error: 'lang is a language tag such as "nl" or "en"' });
const cardSeconds = z.number().min(1.5).max(8);
const fps = z.literal(SUPPORTED_FPS, { error: `fps is ${SUPPORTED_FPS.join(" or ")}` }).default(DEFAULT_FPS);

export const demoLabelSchema = z
  .object({
    text: z.string().trim().min(1, { error: "a label has text" }).max(60, { error: "a label is at most 60 characters" }),
    at: seconds("at").optional(),
    click: z.number().int().min(0).optional(),
    until: seconds("until").optional(),
    zoom: zoomChoice.optional(),
  })
  .strict()
  .refine((l) => (l.at === undefined) !== (l.click === undefined), { error: 'a label has "at" (seconds) or "click" (the number of a click, from 0), not both' });

export const demoSchema = z
  .object({
    lang: tag.default("en"),
    fps,
    fit: z.enum(["auto", "cover", "contain"]).default("auto"),
    title: titleCard.optional(),
    titleSeconds: cardSeconds.default(3),
    closing: closingCard.optional(),
    closingSeconds: cardSeconds.default(4),
    trim: z.object({ start: seconds("trim.start").optional(), end: seconds("trim.end").optional() }).strict().optional(),
    zoom: z
      .object({
        enabled: z.boolean().default(true),
        scale: z.number().min(1.1).max(2.5).optional(),
        lead: z.number().min(0).max(2).optional(),
        easeIn: z.number().min(0.2).max(2).optional(),
        hold: z.number().min(0).max(5).optional(),
        easeOut: z.number().min(0.2).max(2).optional(),
      })
      .strict()
      .default({ enabled: true }),
    cursor: z
      .object({ enabled: z.boolean().default(true), size: z.number().min(0.5).max(2.5).default(1) })
      .strict()
      .default({ enabled: true, size: 1 }),
    labels: z.array(demoLabelSchema).max(60).default([]),
    labelNumbers: z.boolean().default(true),
    blur: z.array(blurRegionSchema).max(50).default([]),
  })
  .strict();

export const screenDemoSchema = z
  .object({
    video: z
      .object({
        src: z.string().min(1),
        width: z.number().int().min(16),
        height: z.number().int().min(16),
        start: seconds("video.start"),
        end: seconds("video.end"),
      })
      .strict(),
    lang: tag,
    fps,
    fit: z.enum(["auto", "cover", "contain"]),
    title: titleCard.optional(),
    titleSeconds: cardSeconds,
    closing: closingCard.optional(),
    closingSeconds: cardSeconds,
    cursor: z.array(sample),
    clicks: z.array(sample),
    cursorEnabled: z.boolean(),
    cursorSize: z.number().min(0.5).max(2.5),
    targets: z.array(
      z
        .object({
          t: z.number(),
          until: z.number(),
          x: z.number(),
          y: z.number(),
          box: box.nullable(),
          point: point.nullable(),
          zoom: z.boolean(),
          scale: z.number().min(1.1).max(2.5).optional(),
          hold: z.number().min(0).max(5).optional(),
        })
        .strict(),
    ),
    zoom: z
      .object({
        enabled: z.boolean(),
        scale: z.number().optional(),
        lead: z.number().optional(),
        easeIn: z.number().optional(),
        hold: z.number().optional(),
        easeOut: z.number().optional(),
      })
      .strict(),
    labels: z.array(z.object({ text: z.string().min(1).max(60), from: z.number(), to: z.number(), number: z.number().int().min(1).nullable() }).strict()),
    blur: z.array(blurRegionSchema),
  })
  .strict()
  .refine((d) => d.video.end > d.video.start, { error: "the part of the recording to show is empty" });

/** @typedef {z.infer<typeof eventsSchema>} ScreenEvents */
/** @typedef {z.infer<typeof demoSchema>} DemoSettings */
/** @typedef {z.input<typeof demoSchema>} DemoSettingsInput */
/** @typedef {z.infer<typeof screenDemoSchema>} ScreenDemoData */
