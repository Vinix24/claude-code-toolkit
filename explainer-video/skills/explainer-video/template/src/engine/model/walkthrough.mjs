// The schema for walkthroughs/<name>/steps.json: what the browser does in a web walkthrough.
// The safety rules of safety.mjs are part of the schema, so a steps file that would pay,
// buy, type a secret or take a final action without the user's confirmation is refused
// before a browser opens. The runner checks the same rules again on the real elements.

import { z } from "zod";
import { PAYMENT_URL, finalWord, paymentWord, secretFieldWord, secretTextReason } from "./safety.mjs";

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

/** @param {string} what */
const webUrl = (what) =>
  z
    .string({ error: `${what} must be a full web address such as https://example.com` })
    .trim()
    .refine(
      (value) => {
        try {
          const url = new URL(value);
          return url.protocol === "https:" || url.protocol === "http:";
        } catch {
          return false;
        }
      },
      { error: `${what} must be a full http or https address, such as https://example.com` },
    );

/** Roles a target may name, as Playwright's getByRole knows them. */
export const TARGET_ROLES = /** @type {const} */ ([
  "button",
  "link",
  "textbox",
  "searchbox",
  "combobox",
  "checkbox",
  "radio",
  "switch",
  "tab",
  "menuitem",
  "option",
  "listitem",
  "heading",
  "img",
  "navigation",
  "dialog",
  "region",
  "row",
  "cell",
  "slider",
  "spinbutton",
  "treeitem",
]);

const nth = z.number().int().min(0).max(50).optional();
const exact = z.boolean().optional();

/** A CSS selector that is safe to put in a style sheet: no braces, no tags. */
const selector = z
  .string({ error: "selector must be text" })
  .trim()
  .min(1, { error: "selector is empty" })
  .max(300, { error: "selector is longer than 300 characters" })
  .refine((s) => !/[{}<>]/.test(s), { error: "selector may not contain { } < or >" });

export const targetSchema = z.union(
  [
    z.object({ role: z.enum(TARGET_ROLES), name: text("target.name", 120).optional(), exact, nth }).strict(),
    z.object({ text: text("target.text", 120), exact, nth }).strict(),
    z.object({ selector, nth }).strict(),
  ],
  { error: 'a target is {"role": "button", "name": "Save"}, {"text": "Get started"} or {"selector": "#search"}' },
);

const label = text("label", 60).optional();
const zoom = z
  .union([z.boolean(), z.number().min(1.1).max(2.5)], { error: "zoom is true, false or a factor from 1.1 to 2.5" })
  .optional();
const pause = z.number().min(0, { error: "pause is zero or more seconds" }).max(10, { error: "pause is at most 10 seconds" }).optional();
const confirmedByUser = z.boolean().optional();

const gotoStep = z.object({ action: z.literal("goto"), url: webUrl("url"), label, pause }).strict();
const clickStep = z.object({ action: z.literal("click"), target: targetSchema, label, zoom, pause, confirmedByUser }).strict();
const typeStep = z
  .object({
    action: z.literal("type"),
    target: targetSchema,
    text: z.string({ error: "text is what to type" }).min(1, { error: "text is empty" }).max(200, { error: "text is longer than 200 characters" }),
    clear: z.boolean().optional(),
    label,
    zoom,
    pause,
  })
  .strict();
const hoverStep = z.object({ action: z.literal("hover"), target: targetSchema, label, zoom, pause }).strict();
const scrollStep = z
  .object({
    action: z.literal("scroll"),
    by: z.number().int().min(-20000).max(20000).refine((n) => n !== 0, { error: "by is a number of pixels, not 0" }).optional(),
    to: targetSchema.optional(),
    label,
    pause,
  })
  .strict()
  .refine((s) => (s.by === undefined) !== (s.to === undefined), { error: 'a scroll step has "by" (pixels, negative is up) or "to" (a target), not both' });
const waitStep = z
  .object({
    action: z.literal("wait"),
    seconds: z.number({ error: "seconds is a number" }).min(0.2, { error: "a wait is at least 0.2 seconds" }).max(30, { error: "a wait is at most 30 seconds" }),
    label,
  })
  .strict();

export const PRESS_KEYS = /** @type {const} */ ([
  "Enter",
  "Escape",
  "Tab",
  "Space",
  "ArrowDown",
  "ArrowUp",
  "ArrowLeft",
  "ArrowRight",
  "PageDown",
  "PageUp",
  "Home",
  "End",
]);
const pressStep = z
  .object({ action: z.literal("press"), key: z.enum(PRESS_KEYS, { error: `key is one of ${PRESS_KEYS.join(", ")}` }), label, zoom, pause, confirmedByUser })
  .strict();

export const STEP_ACTIONS = /** @type {const} */ (["goto", "click", "type", "hover", "scroll", "wait", "press"]);

export const stepSchema = z.discriminatedUnion("action", [gotoStep, clickStep, typeStep, hoverStep, scrollStep, waitStep, pressStep], {
  error: `action must be one of: ${STEP_ACTIONS.join(", ")}`,
});

const blurRect = z
  .object({
    x: z.number().min(0),
    y: z.number().min(0),
    width: z.number().positive(),
    height: z.number().positive(),
  })
  .strict();

export const blurEntrySchema = z.union([z.object({ selector }).strict(), blurRect], {
  error: 'a blur entry is {"selector": "..."} or a rectangle {"x", "y", "width", "height"} in viewport pixels',
});

/**
 * The texts a step is judged by: its target and its label.
 * @param {{target?: {role?: string, name?: string, text?: string, selector?: string}, label?: string}} step
 */
const stepTexts = (step) => [step.target?.name, step.target?.text, step.target?.selector, step.label];

export const stepsSchema = z
  .object({
    url: webUrl("url"),
    viewport: z
      .object({
        width: z.number().int().min(640).max(3840).default(1920),
        height: z.number().int().min(360).max(2160).default(1080),
      })
      .strict()
      .default({ width: 1920, height: 1080 }),
    pace: z.enum(["calm", "normal", "brisk"], { error: 'pace is "calm", "normal" or "brisk"' }).default("normal"),
    seed: z.number().int().min(0).max(2 ** 31).optional(),
    blur: z.array(blurEntrySchema).max(40).default([]),
    login: z
      .object({
        url: webUrl("login.url"),
        check: targetSchema.optional(),
      })
      .strict()
      .optional(),
    steps: z.array(stepSchema).min(1, { error: "a walkthrough has at least one step" }).max(60, { error: "a walkthrough has at most 60 steps" }),
  })
  .strict()
  .superRefine((walk, ctx) => {
    for (const [field, url] of /** @type {[string, string][]} */ ([["url", walk.url], ["login.url", walk.login?.url ?? ""]])) {
      if (url && PAYMENT_URL.test(url)) {
        ctx.addIssue({ code: "custom", path: field.split("."), message: "refused: this address looks like a payment page; the runner never pays or buys" });
      }
    }
    walk.steps.forEach((step, i) => {
      const path = ["steps", i];
      if (step.action === "goto" && PAYMENT_URL.test(step.url)) {
        ctx.addIssue({ code: "custom", path: [...path, "url"], message: "refused: this address looks like a payment page; the runner never pays or buys" });
      }
      if (step.action === "click" || step.action === "press") {
        const texts = stepTexts(step);
        const pay = paymentWord(texts);
        if (pay) {
          ctx.addIssue({
            code: "custom",
            path,
            message: `refused: this step looks like a payment or purchase ("${pay}"). The runner never pays or buys, also not with confirmedByUser`,
          });
        } else {
          const final = finalWord(texts);
          if (final && !step.confirmedByUser) {
            ctx.addIssue({
              code: "custom",
              path,
              message: `this step looks like a final action ("${final}"). The runner stops before it. Ask the user; only after their yes add "confirmedByUser": true to this step`,
            });
          }
        }
      }
      if (step.action === "type") {
        const field = secretFieldWord(stepTexts(step));
        if (field) {
          ctx.addIssue({
            code: "custom",
            path,
            message: `refused: this step types into a credential field ("${field}"). The runner never types passwords, codes or card data; the user logs in themselves`,
          });
        }
        const secret = secretTextReason(step.text);
        if (secret) {
          ctx.addIssue({ code: "custom", path: [...path, "text"], message: `refused: ${secret}. The runner only types text that is not secret` });
        }
      }
    });
  });

/** @typedef {z.infer<typeof stepsSchema>} Walkthrough */
/** @typedef {z.infer<typeof stepSchema>} Step */
/** @typedef {z.infer<typeof targetSchema>} Target */
