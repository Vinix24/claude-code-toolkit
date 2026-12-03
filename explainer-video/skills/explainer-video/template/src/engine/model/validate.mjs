// Validation with readable messages, used by calculateMetadata in the bundle and by the
// CLI in Node. A refusal names the file, the field and what to change.

import { brandSchema } from "./brand.mjs";
import { clipDataSchema, clipSchema } from "./clip-schema.mjs";
import { editSchema, jobSchema } from "./recording.mjs";
import { demoSchema, eventsSchema, screenDemoSchema } from "./screen.mjs";
import { storyboardSchema } from "./storyboard.mjs";
import { stepsSchema } from "./walkthrough.mjs";

/**
 * @param {readonly PropertyKey[]} path
 */
const fieldName = (path) =>
  path
    .map((part, i) => (typeof part === "number" ? `[${part}]` : `${i === 0 ? "" : "."}${String(part)}`))
    .join("");

/**
 * @param {string} file
 * @param {readonly {path: readonly PropertyKey[], message: string}[]} issues
 */
export const formatIssues = (file, issues) =>
  issues.map((issue) => {
    const field = fieldName(issue.path);
    return field ? `${file} > ${field}: ${issue.message}` : `${file}: ${issue.message}`;
  });

export class RefusedError extends Error {
  /**
   * @param {string} summary
   * @param {string[]} problems
   */
  constructor(summary, problems) {
    super([summary, ...problems.map((p) => `  - ${p}`)].join("\n"));
    this.name = "RefusedError";
    this.summary = summary;
    this.problems = problems;
  }
}

/**
 * @template T
 * @param {{safeParse: (raw: unknown) => ({success: true, data: T} | {success: false, error: {issues: readonly {path: readonly PropertyKey[], message: string}[]}})}} schema
 * @param {unknown} raw
 * @param {string} file
 * @param {string} missing
 * @param {string} invalid
 * @returns {T}
 */
const parseWith = (schema, raw, file, missing, invalid) => {
  if (raw === undefined || raw === null) {
    throw new RefusedError(missing, [`${file} is missing.`]);
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new RefusedError(invalid, formatIssues(file, result.error.issues));
  }
  return result.data;
};

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./brand.mjs").Brand}
 */
export const parseBrand = (raw, file = "brand.json") => {
  if (raw === undefined || raw === null) {
    throw new RefusedError("Refused: there is no brand.", [
      `${file} is missing. The skill writes it after asking for your logo, colours and website.`,
    ]);
  }
  return parseWith(brandSchema, raw, file, "Refused: there is no brand.", "Refused: the brand is incomplete or invalid.");
};

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./storyboard.mjs").Storyboard}
 */
export const parseStoryboard = (raw, file = "storyboard") =>
  parseWith(storyboardSchema, raw, file, "Refused: there is no storyboard.", "Refused: the storyboard is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./recording.mjs").Job}
 */
export const parseJob = (raw, file = "job.json") =>
  parseWith(jobSchema, raw, file, "Refused: there is no job.", "Refused: the job is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./recording.mjs").Edit}
 */
export const parseEdit = (raw, file = "edit.json") =>
  parseWith(editSchema, raw, file, "Refused: there is no edit. Run `recordings edit` first.", "Refused: the edit is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./walkthrough.mjs").Walkthrough}
 */
export const parseSteps = (raw, file = "steps.json") =>
  parseWith(stepsSchema, raw, file, "Refused: there is no steps file.", "Refused: the steps file is invalid or unsafe.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./screen.mjs").ScreenEvents}
 */
export const parseEvents = (raw, file = "events.json") =>
  parseWith(eventsSchema, raw, file, "Refused: there is no recording yet. Record one with `screen web` or `screen desktop`.", "Refused: events.json is invalid.");

/**
 * demo.json is optional: without it every default applies.
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./screen.mjs").DemoSettings}
 */
export const parseDemo = (raw, file = "demo.json") =>
  parseWith(demoSchema, raw ?? {}, file, "Refused: there are no demo settings.", "Refused: demo.json is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./screen.mjs").ScreenDemoData}
 */
export const parseScreenDemo = (raw, file = "screen demo") =>
  parseWith(screenDemoSchema, raw, file, "Refused: the screen demo has no data. Render it with src/engine/cli/screen.mjs.", "Refused: the screen demo data is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./clip-schema.mjs").ClipConfig}
 */
export const parseClip = (raw, file = "clip.json") =>
  parseWith(clipSchema, raw, file, "Refused: there is no clip.", "Refused: clip.json is invalid.");

/**
 * @param {unknown} raw
 * @param {string} [file]
 * @returns {import("./clip-schema.mjs").ClipData}
 */
export const parseClipData = (raw, file = "clip edit") =>
  parseWith(clipDataSchema, raw, file, "Refused: the clip has no edit. Make it with src/engine/cli/clips.mjs.", "Refused: the clip edit is invalid.");

/**
 * A storyboard that asks for the light variant needs a brand that has one.
 * @param {import("./brand.mjs").Brand} brand
 * @param {import("./storyboard.mjs").Storyboard} storyboard
 * @param {string} [file]
 */
export const assertVariants = (brand, storyboard, file = "storyboard") => {
  if (brand.variants?.light) {
    return;
  }
  /** @type {string[]} */
  const problems = [];
  storyboard.scenes.forEach((scene, i) => {
    if (scene.variant === "light") {
      problems.push(`${file} > scenes[${i}].variant: "light" needs variants.light in brand.json (at least a background colour)`);
    }
  });
  if (problems.length > 0) {
    throw new RefusedError("Refused: the storyboard uses a variant the brand does not have.", problems);
  }
};
