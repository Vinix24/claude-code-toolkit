// Captions for recordings: words on the cut timeline as @remotion/captions Caption objects,
// and pages of at most N words for the caption layer.

import { createTikTokStyleCaptions } from "@remotion/captions";

/** @typedef {import("@remotion/captions").Caption} Caption */
/** @typedef {import("@remotion/captions").TikTokPage} TikTokPage */
/** @typedef {import("./cut.mjs").Word} Word */
/** @typedef {import("./cut.mjs").Cut} Cut */

/** Pages are first combined over this window, then split on the word maximum. */
export const DEFAULT_COMBINE_MS = 1200;

/** A page also ends after a word that ends in one of these, as in build_segments.py. */
const BREAK_AFTER = /[.,!?;:]$/;

/**
 * Kept words as captions, in milliseconds on the cut timeline plus an offset (for example
 * the length of a title card before the recording). Words that were cut away are skipped.
 * @param {readonly Word[]} words
 * @param {Cut} cut
 * @param {number} [offsetMs]
 * @returns {Caption[]}
 */
export const wordsToCaptions = (words, cut, offsetMs = 0) => {
  /** @type {Caption[]} */
  const captions = [];
  for (const w of words) {
    const start = cut.toCut(w.start);
    const end = cut.toCut(w.end);
    const text = w.word.trim();
    if (start === null || end === null || end <= start || text === "") {
      continue;
    }
    const startMs = Math.round(start * 1000) + offsetMs;
    captions.push({
      text: captions.length === 0 ? text : ` ${text}`,
      startMs,
      endMs: Math.round(end * 1000) + offsetMs,
      timestampMs: startMs,
      confidence: null,
    });
  }
  return captions;
};

/**
 * Splits a phrase into the fewest pages that respect the maximum, as even as possible:
 * four words with a maximum of three become two and two, not three and one.
 * @template T
 * @param {T[]} items
 * @param {number} max
 * @returns {T[][]}
 */
const balancedSplit = (items, max) => {
  const count = Math.ceil(items.length / max);
  const size = Math.floor(items.length / count);
  const larger = items.length % count;
  /** @type {T[][]} */
  const out = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const n = size + (i < larger ? 1 : 0);
    out.push(items.slice(at, at + n));
    at += n;
  }
  return out;
};

/**
 * Pages of at most `maxWordsPerPage` words. createTikTokStyleCaptions combines first; a
 * page is then split after punctuation, and each part into even pages within the maximum.
 * @param {readonly Caption[]} captions
 * @param {{maxWordsPerPage: number, combineWithinMs?: number}} options
 * @returns {TikTokPage[]}
 */
export const paginateCaptions = (captions, { maxWordsPerPage, combineWithinMs = DEFAULT_COMBINE_MS }) => {
  if (!Number.isInteger(maxWordsPerPage) || maxWordsPerPage < 1) {
    throw new Error(`maxWordsPerPage must be a whole number of at least 1, not ${maxWordsPerPage}`);
  }
  const { pages } = createTikTokStyleCaptions({
    captions: [...captions],
    combineTokensWithinMilliseconds: combineWithinMs,
  });
  /** @type {TikTokPage[]} */
  const result = [];
  for (const page of pages) {
    const pageEnd = page.startMs + page.durationMs;
    /** @type {TikTokPage["tokens"][]} */
    const phrases = [];
    let current = /** @type {TikTokPage["tokens"]} */ ([]);
    for (const token of page.tokens) {
      current.push(token);
      if (BREAK_AFTER.test(token.text.trim())) {
        phrases.push(current);
        current = [];
      }
    }
    if (current.length > 0) {
      phrases.push(current);
    }
    const chunks = phrases.flatMap((phrase) => balancedSplit(phrase, maxWordsPerPage));
    chunks.forEach((tokens, i) => {
      const startMs = tokens[0].fromMs;
      const endMs = i < chunks.length - 1 ? chunks[i + 1][0].fromMs : pageEnd;
      result.push({
        text: tokens.map((t) => t.text).join("").trim(),
        startMs,
        durationMs: Math.max(0, endMs - startMs),
        tokens: tokens.map((t, j) => (j === 0 ? { ...t, text: t.text.trimStart() } : t)),
      });
    });
  }
  return result;
};
