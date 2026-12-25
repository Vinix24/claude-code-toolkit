// Clips: a fragment of a longer video (a podcast, an interview, a talk) with brand captions,
// a name line and a credit line, in 9:16, 4:5 and 16:9. No script and no retakes: the clip
// says what was said. This file holds the edit itself: trimming, cuts in the middle,
// corrections of words the transcription got wrong, one crop per camera shot on the face in
// view, and when the name line shows. The schema of clip.json is in clip-schema.mjs.
//
// Every time is in seconds of the source video; the edit that comes out is in milliseconds
// on the clip's own timeline.

import { SCREEN_FORMATS, SCREEN_SAFE_ZONES } from "./formats.mjs";

/** @typedef {{word: string, start: number, end: number}} ClipWord */
/** @typedef {{t: number, x: number, y: number}} FaceSample */
/** @typedef {{from: number, to: number, fromMs: number, toMs: number}} ClipSegment */
/** @typedef {{fromMs: number, toMs: number, faceX: number, faceY: number, speaker: boolean}} ClipShot */
/** @typedef {"9x16" | "4x5" | "16x9"} ClipFormat */

export const CLIP_FORMAT_NAMES = /** @type {ClipFormat[]} */ (["9x16", "4x5", "16x9"]);
export const DEFAULT_CLIP_FORMATS = /** @type {ClipFormat[]} */ (["9x16", "16x9"]);
export const DEFAULT_END_CARD_SECONDS = 2.5;

/** @typedef {import("./clip-schema.mjs").ClipConfig} ClipConfig */
/** @typedef {import("./clip-schema.mjs").ClipData} ClipData */

/**
 * Whisper sometimes splits one written word in two: "AI" and "-workflow", "5" and "%". Those
 * halves are joined, so a caption never breaks inside a word.
 * @param {readonly ClipWord[]} words
 * @returns {ClipWord[]}
 */
export const joinSplitWords = (words) => {
  /** @type {ClipWord[]} */
  const out = [];
  for (const w of words) {
    const text = w.word.trim();
    const last = out[out.length - 1];
    if (last && (/^-\p{L}/u.test(text) || /^%[.,!?;:]?$/.test(text))) {
      out[out.length - 1] = { word: `${last.word.trim()}${text}`, start: last.start, end: w.end };
    } else {
      out.push({ ...w, word: text });
    }
  }
  return out;
};

/**
 * Replaces words by their number in the transcript. `replace: []` removes them, for example
 * the other person's "yes". The same number of strings keeps each word's time; one string for
 * several words takes the time of the whole stretch; any other count needs a start and end
 * per word.
 * @param {readonly ClipWord[]} words
 * @param {NonNullable<ClipConfig["words"]>} [corrections]
 * @returns {ClipWord[]}
 */
export const applyCorrections = (words, corrections = []) => {
  const sorted = [...corrections].sort((a, b) => b.from - a.from);
  const out = words.map((w) => ({ ...w }));
  for (const c of sorted) {
    const to = c.to ?? c.from;
    if (to >= out.length || to < c.from) {
      throw new Error(`words: correction ${c.from} to ${to} is outside the ${out.length} words of the transcript`);
    }
    const old = out.slice(c.from, to + 1);
    const strings = c.replace.filter((w) => typeof w === "string").length;
    if (strings > 0 && c.replace.length !== old.length && c.replace.length !== 1) {
      throw new Error(`words: correction ${c.from} to ${to} changes the number of words; give each new word a start and an end`);
    }
    const replacement = c.replace.map((w, i) =>
      typeof w !== "string"
        ? w
        : c.replace.length === old.length
          ? { word: w, start: old[i].start, end: old[i].end }
          : { word: w, start: old[0].start, end: old[old.length - 1].end },
    );
    out.splice(c.from, old.length, ...replacement);
  }
  return out;
};

/**
 * The stretches of the source that stay, after trimming and after the cuts in the middle.
 * Each one knows its place on the clip's own timeline.
 * @param {{start: number, end: number, cut?: readonly {from: number, to: number}[]}} options
 * @returns {ClipSegment[]}
 */
export const buildSegments = ({ start, end, cut = [] }) => {
  const removed = cut.map((c) => ({ from: Math.max(start, c.from), to: Math.min(end, c.to) })).sort((a, b) => a.from - b.from);
  /** @type {ClipSegment[]} */
  const segments = [];
  let at = start;
  let offset = 0;
  for (const c of [...removed, { from: end, to: end }]) {
    if (c.from < at) {
      throw new Error(`cut: ${c.from} to ${c.to} overlaps an earlier cut or lies outside the clip`);
    }
    if (c.from > at) {
      segments.push({ from: at, to: c.from, fromMs: Math.round(offset * 1000), toMs: Math.round((offset + c.from - at) * 1000) });
      offset += c.from - at;
    }
    at = c.to;
  }
  if (segments.length === 0) {
    throw new Error("the clip is empty: start, end and cut leave nothing");
  }
  return segments;
};

/**
 * A source time as milliseconds on the clip's timeline, or null when that part was cut away.
 * @param {readonly ClipSegment[]} segments
 * @param {number} t
 */
export const toClipMs = (segments, t) => {
  const seg = segments.find((s) => t >= s.from - 0.02 && t <= s.to + 0.02);
  return seg ? Math.max(seg.fromMs, Math.min(seg.toMs, seg.fromMs + Math.round((t - seg.from) * 1000))) : null;
};

/** @param {number[]} values */
const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * Shots between the camera changes and the joins, each with the centre of the face in view
 * (as a fraction of the picture) and whether the speaker is the one in view.
 *
 * `speaker` says on which side of their own camera picture the speaker sits ("left" or
 * "right"), which tells two cameras of an interview apart; "any" counts every face. Without
 * face samples (null) the picture is centred and every shot counts as the speaker. A `focus`
 * entry sets the centre by hand from its `from` until its `to` (or the next entry).
 * @param {{cameraCuts: readonly number[], faces: readonly FaceSample[] | null, segments: readonly ClipSegment[], speaker?: "left" | "right" | "any", focus?: ClipConfig["focus"]}} options
 * @returns {ClipShot[]}
 */
export const buildShots = ({ cameraCuts, faces, segments, speaker = "any", focus = [] }) => {
  /** @type {ClipShot[]} */
  const shots = [];
  const manual = [...focus].sort((a, b) => a.from - b.from);
  for (const seg of segments) {
    const edges = [
      ...new Set([
        seg.from,
        ...cameraCuts.filter((c) => c > seg.from + 0.02 && c < seg.to - 0.02),
        ...manual.flatMap((f) => [f.from, f.to ?? -1]).filter((t) => t > seg.from + 0.02 && t < seg.to - 0.02),
        seg.to,
      ]),
    ].sort((a, b) => a - b);
    for (let i = 0; i < edges.length - 1; i++) {
      const from = edges[i];
      const to = edges[i + 1];
      const inside = (faces ?? []).filter((f) => f.t >= from + 0.05 && f.t < to - 0.05);
      const samples = inside.length ? inside : (faces ?? []).filter((f) => f.t >= from && f.t < to);
      const mid = from + 0.01;
      const set = [...manual].reverse().find((f) => f.from <= mid && (f.to === undefined || mid < f.to));
      const faceX = set ? set.x : samples.length ? median(samples.map((f) => f.x)) : 0.5;
      const faceY = set?.y ?? (samples.length ? median(samples.map((f) => f.y)) : 0.3);
      const seen = set !== undefined || samples.length > 0;
      shots.push({
        fromMs: seg.fromMs + Math.round((from - seg.from) * 1000),
        toMs: seg.fromMs + Math.round((to - seg.from) * 1000),
        faceX,
        faceY,
        speaker: faces === null && !set ? true : seen && (speaker === "any" || (speaker === "left" ? faceX < 0.5 : faceX >= 0.5)),
      });
    }
  }
  return shots;
};

const FLASH_MS = 400;

/**
 * A clip that starts just before a camera change opens with a flash of the previous shot.
 * That flash goes: the picture holds the first frame of the next shot until the change.
 * @param {ClipShot[]} shots
 * @returns {{shots: ClipShot[], freezeMs: number}}
 */
export const dropFlash = (shots) => {
  if (shots.length < 2 || shots[0].toMs - shots[0].fromMs >= FLASH_MS) {
    return { shots, freezeMs: 0 };
  }
  const [first, second, ...rest] = shots;
  return { shots: [{ ...second, fromMs: first.fromMs }, ...rest], freezeMs: second.fromMs };
};

/**
 * The words inside the clip as captions on the clip's timeline. A word belongs to the
 * stretch it starts in; when it runs over a join it stops there.
 * @param {readonly ClipWord[]} words
 * @param {readonly ClipSegment[]} segments
 * @returns {import("@remotion/captions").Caption[]}
 */
export const clipCaptions = (words, segments) => {
  /** @type {import("@remotion/captions").Caption[]} */
  const captions = [];
  for (const w of words) {
    const text = w.word.trim();
    const seg = segments.find((s) => w.start >= s.from - 0.02 && w.start < s.to);
    if (!text || !seg) {
      continue;
    }
    const startMs = seg.fromMs + Math.max(0, Math.round((w.start - seg.from) * 1000));
    const endMs = Math.max(startMs + 1, Math.min(seg.toMs, seg.fromMs + Math.round((w.end - seg.from) * 1000)));
    captions.push({ text: captions.length ? ` ${text}` : text, startMs, endMs, timestampMs: startMs, confidence: null });
  }
  if (captions.length) {
    captions[0].text = captions[0].text.replace(/^./u, (c) => c.toUpperCase());
  }
  return captions;
};

const NAME_MIN_MS = 2000;
const NAME_MAX_MS = 5000;

/**
 * The name line shows in the first shot of at least two seconds in which the speaker is in
 * view, for at most five seconds, so that nobody else gets the speaker's name.
 * @param {readonly ClipShot[]} shots
 */
export const nameWindow = (shots) => {
  const shot = shots.find((s) => s.speaker && s.toMs - s.fromMs >= NAME_MIN_MS);
  if (!shot) {
    return null;
  }
  const fromMs = shot.fromMs === 0 ? 300 : shot.fromMs;
  return { fromMs, toMs: Math.min(shot.toMs, fromMs + NAME_MAX_MS) };
};

/**
 * The other person's name line: the first shot of at least two seconds that shows a face that
 * is not the speaker's. Only known when `speaker` says which side the speaker sits on.
 * @param {readonly ClipShot[]} shots
 * @param {"left" | "right" | "any"} [speaker]
 */
export const otherNameWindow = (shots, speaker = "any") => {
  if (speaker === "any") {
    return null;
  }
  const shot = shots.find((s) => !s.speaker && s.toMs - s.fromMs >= NAME_MIN_MS);
  if (!shot) {
    return null;
  }
  const fromMs = shot.fromMs === 0 ? 300 : shot.fromMs;
  return { fromMs, toMs: Math.min(shot.toMs, fromMs + NAME_MAX_MS) };
};

/**
 * The whole edit. Words, face samples and camera cuts are in source seconds; `clip.offset`
 * is where the working copy of the video starts in the source.
 * @param {{config: ClipConfig, words: readonly ClipWord[], faces: readonly FaceSample[] | null, cameraCuts: readonly number[], clip: {src: string, width: number, height: number, fps: number, offset: number, sourceDuration: number}, lang?: string}} options
 * @returns {ClipData}
 */
export const buildClip = ({ config, words, faces, cameraCuts, clip, lang }) => {
  const start = config.start ?? 0;
  const end = Math.min(config.end ?? clip.sourceDuration, clip.sourceDuration);
  const segments = buildSegments({ start, end, cut: config.cut });
  const { shots, freezeMs } = dropFlash(buildShots({ cameraCuts, faces, segments, speaker: config.speaker, focus: config.focus }));
  const shown = config.name ? nameWindow(shots) : null;
  const other = config.otherName ? otherNameWindow(shots, config.speaker) : null;
  return {
    fps: clip.fps,
    durationMs: segments[segments.length - 1].toMs,
    src: clip.src,
    source: { width: clip.width, height: clip.height },
    segments: segments.map((s) => ({ srcSec: Math.max(0, s.from - clip.offset), fromMs: s.fromMs, toMs: s.toMs })),
    freezeMs,
    shots,
    captions: clipCaptions(applyCorrections(words, config.words), segments),
    name: shown && config.name ? { text: config.name, ...shown } : null,
    otherName: other && config.otherName ? { text: config.otherName, ...other } : null,
    credit: config.credit ?? null,
    closing: config.closing ?? null,
    lang: lang ?? config.language ?? "en",
  };
};

/** How far a crop may zoom in to bring a face down to its place. */
export const CLIP_MAX_ZOOM = 1.12;

/**
 * Where a face sits vertically at the highest: about a quarter down the safe rectangle.
 * @param {ClipFormat} format
 */
export const faceLine = (format) => {
  const { safe } = SCREEN_SAFE_ZONES[format];
  return Math.round(safe.top + 0.236 * (safe.bottom - safe.top));
};

/**
 * Place and size of the source picture in the frame for one shot. The picture covers the
 * frame. Where that crops the sides, the face goes to the horizontal centre of the safe zone
 * and the picture zooms in a little when the face would sit too high. The crop never moves
 * within a shot.
 * @param {{faceX: number, faceY: number}} shot
 * @param {{width: number, height: number}} source
 * @param {ClipFormat} format
 */
export const frameShot = (shot, source, format) => {
  const { width: W, height: H } = SCREEN_FORMATS[format];
  const zone = SCREEN_SAFE_ZONES[format];
  const cover = Math.max(W / source.width, H / source.height);
  const baseWidth = source.width * cover;
  const baseHeight = source.height * cover;
  const line = faceLine(format);
  const cropsSides = baseWidth > W + 1;
  const zoom = cropsSides ? Math.min(CLIP_MAX_ZOOM, Math.max(1, line / Math.max(1, shot.faceY * baseHeight))) : 1;
  const width = baseWidth * zoom;
  const height = baseHeight * zoom;
  const clamp = (/** @type {number} */ value, /** @type {number} */ min) => Math.min(0, Math.max(min, value));
  return {
    width,
    height,
    left: clamp(zone.centerX - shot.faceX * width, W - width),
    top: clamp(line - shot.faceY * height, H - height),
  };
};

/** Sizes of the name and credit lines per format, in pixels. */
export const CLIP_LINES = /** @type {Record<ClipFormat, {name: number, credit: number, bar: number, gap: number}>} */ ({
  "9x16": { name: 44, credit: 28, bar: 6, gap: 50 },
  "4x5": { name: 42, credit: 27, bar: 6, gap: 44 },
  "16x9": { name: 40, credit: 26, bar: 6, gap: 36 },
});
