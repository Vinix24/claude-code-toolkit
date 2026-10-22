// Cutting a recording from its word timestamps: drop filler words and silences, keep the
// rest with a little padding, and map times between the source and the cut timeline.
// Ported from build_segments.py of the iPhone edit. The defaults are the values used there;
// that script is the only measurement behind them.
//
// Plain JavaScript without dependencies, so it runs in Node, in the bundle and in tests.

/** Seconds of padding before and after every kept word, after the last word, and the largest gap that is closed. */
export const CUT_DEFAULTS = Object.freeze({ pad: 0.12, endPad: 0.3, mergeGap: 0.15 });

/** Filler words per language. Configurable per job. */
export const FILLERS = Object.freeze({
  nl: Object.freeze(["eh", "ehm", "uhm", "uh", "uhh", "uhhh", "hm", "hmm", "nou"]),
  en: Object.freeze(["uh", "uhh", "uhm", "um", "umm", "erm", "er", "hm", "hmm"]),
});

/**
 * @typedef {object} Word  A word with its time in the source, in seconds.
 * @property {string} word
 * @property {number} start
 * @property {number} end
 */

/**
 * @typedef {object} Segment  A kept stretch of the source, in seconds.
 * @property {number} start
 * @property {number} end
 */

/**
 * Lower case without punctuation, for comparing with the filler list.
 * @param {string} word
 */
export const normalizeWord = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * The filler list for a language code such as "nl" or "en-GB". Unknown languages get none.
 * @param {string | undefined} language
 * @returns {readonly string[]}
 */
export const fillersFor = (language) => {
  const base = (language ?? "").toLowerCase().split("-")[0];
  return base === "nl" || base === "en" ? FILLERS[base] : [];
};

/**
 * @typedef {object} CutOptions
 * @property {number} [pad]
 * @property {number} [endPad]
 * @property {number} [mergeGap]
 * @property {readonly string[]} [fillers]
 * @property {number} [sourceDuration]  clamps the last segment to the end of the clip
 */

/**
 * Keep-segments from word timestamps. Fillers are dropped; silences longer than the merge
 * gap become cuts.
 * @param {readonly Word[]} words  in source order
 * @param {CutOptions} [options]
 * @returns {{kept: Word[], dropped: Word[], segments: Segment[]}}
 */
export const keepSegments = (words, options = {}) => {
  const pad = options.pad ?? CUT_DEFAULTS.pad;
  const endPad = options.endPad ?? CUT_DEFAULTS.endPad;
  const mergeGap = options.mergeGap ?? CUT_DEFAULTS.mergeGap;
  const fillers = new Set((options.fillers ?? []).map(normalizeWord));
  const limit = options.sourceDuration ?? Infinity;

  const sorted = [...words].filter((w) => w.end > w.start).sort((a, b) => a.start - b.start);
  const kept = sorted.filter((w) => !fillers.has(normalizeWord(w.word)) && normalizeWord(w.word) !== "");
  const keptSet = new Set(kept);
  const dropped = sorted.filter((w) => !keptSet.has(w));

  /** @type {Segment[]} */
  const segments = [];
  kept.forEach((w, i) => {
    const start = Math.max(0, w.start - pad);
    const end = Math.min(limit, w.end + (i === kept.length - 1 ? endPad : pad));
    const last = segments[segments.length - 1];
    if (last && start - last.end < mergeGap) {
      last.end = Math.max(last.end, end);
    } else {
      segments.push({ start, end });
    }
  });
  return { kept, dropped, segments: segments.filter((s) => s.end > s.start) };
};

/**
 * @typedef {object} Cut
 * @property {Segment[]} segments
 * @property {number[]} offsets  where each segment starts on the cut timeline, in seconds
 * @property {number} duration   length of the cut timeline, in seconds
 * @property {(sourceTime: number) => number | null} toCut     source time to cut time; null when that moment was cut away
 * @property {(cutTime: number) => number} toSource            cut time to source time, clamped to the cut timeline
 */

/**
 * The mapping between a source and its cut timeline. At a boundary between two segments the
 * cut time belongs to the later segment, the one whose frame is shown.
 * @param {readonly Segment[]} segments  sorted and not overlapping
 * @returns {Cut}
 */
export const makeCut = (segments) => {
  /** @type {number[]} */
  const offsets = [];
  let duration = 0;
  for (const s of segments) {
    offsets.push(duration);
    duration += s.end - s.start;
  }
  const toCut = (/** @type {number} */ t) => {
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (t < s.start) {
        return null;
      }
      if (t <= s.end) {
        return offsets[i] + (t - s.start);
      }
    }
    return null;
  };
  const toSource = (/** @type {number} */ c) => {
    if (segments.length === 0) {
      return 0;
    }
    const clamped = Math.max(0, Math.min(duration, c));
    for (let i = segments.length - 1; i >= 0; i--) {
      if (clamped >= offsets[i]) {
        return segments[i].start + Math.min(clamped - offsets[i], segments[i].end - segments[i].start);
      }
    }
    return segments[0].start;
  };
  return { segments: segments.map((s) => ({ ...s })), offsets, duration, toCut, toSource };
};
