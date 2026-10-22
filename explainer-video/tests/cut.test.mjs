// The cutter: keep-segments from word timestamps and the mapping between source time and
// cut time. Pure functions, so these tests need no install.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { TEMPLATE } from "./helpers.mjs";

const { CUT_DEFAULTS, FILLERS, fillersFor, keepSegments, makeCut } = await import(
  pathToFileURL(path.join(TEMPLATE, "src", "engine", "model", "cut.mjs")).href
);

const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} vs ${expected}`);

test("defaults are the values of build_segments.py", () => {
  assert.deepEqual({ ...CUT_DEFAULTS }, { pad: 0.12, endPad: 0.3, mergeGap: 0.15 });
  assert.deepEqual([...FILLERS.nl], ["eh", "ehm", "uhm", "uh", "uhh", "uhhh", "hm", "hmm", "nou"]);
  assert.deepEqual(fillersFor("nl-NL"), FILLERS.nl);
  assert.deepEqual(fillersFor("fr"), []);
});

test("fillers are dropped, words are padded, the last word gets the end pad", () => {
  const words = [
    { word: "Dit", start: 1.0, end: 1.2 },
    { word: "ehm,", start: 1.3, end: 1.6 },
    { word: "werkt.", start: 3.0, end: 3.4 },
  ];
  const { kept, dropped, segments } = keepSegments(words, { fillers: FILLERS.nl });
  assert.deepEqual(kept.map((w) => w.word), ["Dit", "werkt."]);
  assert.deepEqual(dropped.map((w) => w.word), ["ehm,"]);
  assert.equal(segments.length, 2);
  close(segments[0].start, 0.88, "first start");
  close(segments[0].end, 1.32, "first end");
  close(segments[1].start, 2.88, "second start");
  close(segments[1].end, 3.7, "last end has the 0.30 s end pad");
});

test("gaps under the merge gap are closed, longer gaps become cuts", () => {
  const words = [
    { word: "a", start: 0.5, end: 0.7 },
    { word: "b", start: 0.9, end: 1.1 },
    { word: "c", start: 2.0, end: 2.2 },
  ];
  const { segments } = keepSegments(words);
  assert.equal(segments.length, 2, "a and b merge: padded gap is -0.04 s");
  close(segments[0].start, 0.38, "start");
  close(segments[0].end, 1.22, "merged end");
});

test("padding never runs before zero or past the end of the clip", () => {
  const { segments } = keepSegments([{ word: "hoi", start: 0.05, end: 2.9 }], { sourceDuration: 3.0 });
  close(segments[0].start, 0, "start clamped");
  close(segments[0].end, 3.0, "end clamped to the clip");
});

test("toCut and toSource map inside segments and at their boundaries", () => {
  const cut = makeCut([
    { start: 1, end: 3 },
    { start: 5, end: 6 },
    { start: 10, end: 12 },
  ]);
  close(cut.duration, 5, "duration");
  assert.deepEqual(cut.offsets, [0, 2, 3]);

  close(cut.toCut(1), 0, "start of the first segment");
  close(cut.toCut(2.5), 1.5, "inside the first segment");
  close(cut.toCut(3), 2, "end of the first segment");
  close(cut.toCut(5), 2, "start of the second segment meets the end of the first");
  close(cut.toCut(6), 3, "end of the second segment");
  close(cut.toCut(12), 5, "end of the last segment");
  assert.equal(cut.toCut(0.5), null, "before the first segment");
  assert.equal(cut.toCut(4), null, "inside a cut");
  assert.equal(cut.toCut(12.01), null, "after the last segment");

  close(cut.toSource(0), 1, "cut start");
  close(cut.toSource(1.5), 2.5, "inside the first segment");
  close(cut.toSource(2), 5, "a boundary belongs to the later segment");
  close(cut.toSource(3), 10, "next boundary");
  close(cut.toSource(5), 12, "cut end");
  close(cut.toSource(-1), 1, "clamped below");
  close(cut.toSource(99), 12, "clamped above");
});

test("toSource undoes toCut for every kept moment", () => {
  const cut = makeCut([
    { start: 0.4, end: 1.9 },
    { start: 2.5, end: 4.0 },
  ]);
  for (let t = 0.4; t <= 4.0; t += 0.05) {
    const c = cut.toCut(t);
    if (c === null) continue;
    const back = cut.toSource(c);
    const sameMoment = Math.abs(back - t) < 1e-9 || (Math.abs(t - 1.9) < 1e-9 && Math.abs(back - 2.5) < 1e-9);
    assert.ok(sameMoment, `t=${t} -> ${c} -> ${back}`);
  }
});

test("no words means no segments", () => {
  assert.deepEqual(keepSegments([]).segments, []);
  assert.equal(makeCut([]).duration, 0);
});
