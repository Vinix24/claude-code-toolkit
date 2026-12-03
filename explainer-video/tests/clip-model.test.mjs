// The clip edit and the caption style. Pure functions, so no install is needed.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { TEMPLATE } from "./helpers.mjs";

const load = (name) => import(pathToFileURL(path.join(TEMPLATE, "src", "engine", "model", name)).href);
const clip = await load("clip.mjs");
const style = await load("caption-style.mjs");
const { SCREEN_SAFE_ZONES } = await load("formats.mjs");
const { resolvePalette } = await load("palette.mjs");

const words = [
  { word: "And", start: 0, end: 0.1 },
  { word: "an", start: 0.1, end: 0.3 },
  { word: "AI", start: 0.3, end: 0.6 },
  { word: "workflow.", start: 0.6, end: 1.0 },
  { word: "Yes.", start: 1.2, end: 1.4 },
];

test("corrections replace words by number, keep or span the times, and remove words", () => {
  const out = clip.applyCorrections(words, [
    { from: 2, to: 3, replace: ["AI-workflow."] },
    { from: 4, replace: [] },
    { from: 0, replace: ["So"] },
  ]);
  assert.deepEqual(out, [
    { word: "So", start: 0, end: 0.1 },
    { word: "an", start: 0.1, end: 0.3 },
    { word: "AI-workflow.", start: 0.3, end: 1.0 },
  ]);
  const timed = clip.applyCorrections(words, [{ from: 1, replace: [{ word: "a", start: 0.1, end: 0.2 }, { word: "new", start: 0.2, end: 0.3 }] }]);
  assert.equal(timed.length, 6);
  assert.throws(() => clip.applyCorrections(words, [{ from: 9, replace: [] }]), /outside the 5 words/);
  assert.throws(() => clip.applyCorrections(words, [{ from: 0, to: 2, replace: ["one", "two"] }]), /start and an end/);
});

test("halves of one written word are joined", () => {
  const joined = clip.joinSplitWords([
    { word: " AI", start: 1, end: 1.2 },
    { word: "-workflow,", start: 1.2, end: 1.8 },
    { word: "5", start: 2, end: 2.2 },
    { word: "%", start: 2.2, end: 2.5 },
    { word: "- no", start: 3, end: 3.2 },
  ]);
  assert.deepEqual(joined.map((w) => [w.word, w.start, w.end]), [["AI-workflow,", 1, 1.8], ["5%", 2, 2.5], ["- no", 3, 3.2]]);
});

test("a cut in the middle removes that stretch and moves the rest up", () => {
  const segments = clip.buildSegments({ start: 1, end: 10, cut: [{ from: 4, to: 6 }] });
  assert.deepEqual(segments, [
    { from: 1, to: 4, fromMs: 0, toMs: 3000 },
    { from: 6, to: 10, fromMs: 3000, toMs: 7000 },
  ]);
  assert.equal(clip.toClipMs(segments, 2), 1000);
  assert.equal(clip.toClipMs(segments, 5), null);
  assert.equal(clip.toClipMs(segments, 7), 4000);
  const captions = clip.clipCaptions(
    [
      { word: "before", start: 3, end: 4.3 },
      { word: "gone", start: 4.5, end: 5 },
      { word: "after", start: 6.2, end: 6.6 },
    ],
    segments,
  );
  assert.deepEqual(captions.map((c) => [c.text, c.startMs, c.endMs]), [["Before", 2000, 3000], [" after", 3200, 3600]]);
  assert.throws(() => clip.buildSegments({ start: 0, end: 10, cut: [{ from: 2, to: 5 }, { from: 4, to: 6 }] }), /overlaps/);
  assert.throws(() => clip.buildSegments({ start: 0, end: 2, cut: [{ from: 0, to: 2 }] }), /empty/);
});

test("shots follow camera changes and joins, with the face in view and the speaker's side", () => {
  const segments = clip.buildSegments({ start: 0, end: 10, cut: [{ from: 4, to: 5 }] });
  const faces = [
    { t: 1, x: 0.3, y: 0.25 },
    { t: 3, x: 0.7, y: 0.3 },
    { t: 7, x: 0.32, y: 0.2 },
  ];
  const shots = clip.buildShots({ cameraCuts: [2, 6], faces, segments, speaker: "left" });
  assert.deepEqual(shots.map((s) => [s.fromMs, s.toMs, s.faceX, s.speaker]), [
    [0, 2000, 0.3, true],
    [2000, 4000, 0.7, false],
    [4000, 5000, 0.5, false],
    [5000, 9000, 0.32, true],
  ]);
  assert.ok(clip.buildShots({ cameraCuts: [2], faces, segments, speaker: "any" }).every((s) => s.speaker || s.faceX === 0.5));
  const blind = clip.buildShots({ cameraCuts: [2], faces: null, segments });
  assert.ok(blind.every((s) => s.speaker && s.faceX === 0.5), "without face data the crop is centred and every shot counts");
  const aimed = clip.buildShots({ cameraCuts: [], faces: null, segments: clip.buildSegments({ start: 0, end: 10 }), focus: [{ from: 0, x: 0.2 }, { from: 5, x: 0.8, y: 0.4 }] });
  assert.deepEqual(aimed.map((s) => [s.fromMs, s.faceX, s.faceY]), [[0, 0.2, 0.3], [5000, 0.8, 0.4]]);
});

test("a flash before the first camera change becomes a held frame; the name waits for the speaker", () => {
  const shots = [
    { fromMs: 0, toMs: 210, faceX: 0.7, faceY: 0.3, speaker: false },
    { fromMs: 210, toMs: 1500, faceX: 0.7, faceY: 0.3, speaker: false },
    { fromMs: 1500, toMs: 9000, faceX: 0.3, faceY: 0.3, speaker: true },
  ];
  const dropped = clip.dropFlash(shots);
  assert.equal(dropped.freezeMs, 210);
  assert.equal(dropped.shots.length, 2);
  assert.equal(dropped.shots[0].fromMs, 0);
  assert.deepEqual(clip.nameWindow(dropped.shots), { fromMs: 1500, toMs: 6500 });
  assert.deepEqual(clip.nameWindow([{ fromMs: 0, toMs: 3000, faceX: 0.3, faceY: 0.3, speaker: true }]), { fromMs: 300, toMs: 3000 });
  assert.equal(clip.nameWindow([{ fromMs: 0, toMs: 1000, faceX: 0.3, faceY: 0.3, speaker: true }]), null);
  assert.deepEqual(clip.otherNameWindow(dropped.shots, "left"), null, "the other person's shot is shorter than two seconds");
  assert.deepEqual(clip.otherNameWindow([...dropped.shots, { fromMs: 9000, toMs: 12000, faceX: 0.7, faceY: 0.3, speaker: false }], "left"), { fromMs: 9000, toMs: 12000 });
  assert.equal(clip.otherNameWindow([{ fromMs: 0, toMs: 9000, faceX: 0.7, faceY: 0.3, speaker: false }], "any"), null, "without a side nobody is the other");
});

test("the whole edit: working-copy offset, name line, credit and language", () => {
  const data = clip.buildClip({
    config: { source: "x.mp4", start: 100, end: 110, name: "Sam Example", otherName: "Robin Host", credit: "From The Example Show", speaker: "any", words: [{ from: 1, replace: [] }] },
    words: [
      { word: "hello", start: 100.5, end: 101 },
      { word: "uh", start: 101, end: 101.2 },
      { word: "world.", start: 101.4, end: 102 },
    ],
    faces: [{ t: 103, x: 0.4, y: 0.3 }],
    cameraCuts: [],
    clip: { src: "clips/clip.mp4", width: 1920, height: 1080, fps: 25, offset: 99, sourceDuration: 600 },
    lang: "en",
  });
  assert.equal(data.durationMs, 10000);
  assert.deepEqual(data.segments, [{ srcSec: 1, fromMs: 0, toMs: 10000 }]);
  assert.deepEqual(data.captions.map((c) => c.text), ["Hello", " world."]);
  assert.deepEqual(data.name, { text: "Sam Example", fromMs: 300, toMs: 5300 });
  assert.equal(data.credit, "From The Example Show");
  assert.equal(data.otherName, null, "speaker is any, so there is no other person to name");
  assert.equal(data.lang, "en");
});

test("the crop puts the face on the centre of the safe zone and never moves the picture off the frame", () => {
  const source = { width: 1920, height: 1080 };
  const left = clip.frameShot({ faceX: 0.35, faceY: 0.3 }, source, "9x16");
  assert.equal(Math.round(left.height), 1920);
  assert.equal(left.top, 0);
  assert.ok(Math.abs(left.left + 0.35 * left.width - 502) < 1, "the face sits on x 502");
  const high = clip.frameShot({ faceX: 0.5, faceY: 0.2 }, source, "9x16");
  assert.ok(high.height > 1920 && high.height <= 1920 * clip.CLIP_MAX_ZOOM + 1, "a high face zooms in, within the maximum");
  const edge = clip.frameShot({ faceX: 0.02, faceY: 0.3 }, source, "9x16");
  assert.equal(edge.left, 0, "a face at the edge keeps the picture inside the frame");
  assert.deepEqual(clip.frameShot({ faceX: 0.2, faceY: 0.1 }, source, "16x9"), { width: 1920, height: 1080, left: 0, top: 0 });
  assert.equal(clip.faceLine("9x16"), 500);
});

const palette = resolvePalette({ background: "#14213D", accent: "#FCA311", text: "#FFFFFF", onAccent: "#14213D" });

test("without a captions block the active word sits in the accent box, in the caption band", () => {
  const s = style.resolveCaptionStyle({}, palette, "9x16");
  assert.deepEqual(s.highlight, { style: "box", color: "#FCA311", textColor: "#14213D", radius: 12, thickness: 8 });
  assert.equal(s.weight, 800);
  assert.equal(s.color, "#FFFFFF");
  assert.equal(s.scale, 1);
  assert.equal(s.position, "bottom");
  assert.equal(s.maxWordsPerPage, undefined);
  assert.deepEqual(style.captionBandAt(SCREEN_SAFE_ZONES["9x16"], s.position, s.offsetY), { top: 1050, bottom: 1200 });
});

test("the highlight, size, place and words per page come from the brand, per format where given", () => {
  const brand = {
    captions: {
      highlight: { style: "underline", color: "#00FF88", thickness: 10 },
      color: "#FFFDE7",
      weight: 600,
      uppercase: true,
      scale: { "9x16": 1.2 },
      position: { "16x9": "top" },
      offsetY: -40,
      maxWordsPerPage: { "9x16": 2, "16x9": 6 },
    },
  };
  const tall = style.resolveCaptionStyle(brand, palette, "9x16");
  assert.deepEqual(tall.highlight, { style: "underline", color: "#00FF88", textColor: "#FFFDE7", radius: 12, thickness: 10 });
  assert.deepEqual([tall.weight, tall.uppercase, tall.scale, tall.position, tall.offsetY, tall.maxWordsPerPage], [600, true, 1.2, "bottom", -40, 2]);
  const wide = style.resolveCaptionStyle(brand, palette, "16x9");
  assert.deepEqual([wide.scale, wide.position, wide.maxWordsPerPage], [1, "top", 6]);
  assert.equal(style.resolveCaptionStyle(brand, palette, "4x5").maxWordsPerPage, undefined);
  assert.equal(style.resolveCaptionStyle({ captions: { highlight: { style: "color" } } }, palette, "9x16").highlight.textColor, "#FCA311");
  assert.equal(style.resolveCaptionStyle({ captions: { highlight: { style: "none" } } }, palette, "9x16").highlight.textColor, "#FFFFFF");
  assert.equal(style.resolveCaptionStyle({ captions: { highlight: { color: "#FFFFFF" } } }, palette, "9x16").highlight.textColor, "#14213D", "text on a light box is dark");
  const zone = SCREEN_SAFE_ZONES["9x16"];
  assert.deepEqual(style.captionBandAt(zone, "bottom", -40), { top: 1010, bottom: 1160 });
  const middle = style.captionBandAt(zone, "middle");
  assert.equal(middle.bottom - middle.top, 150);
  assert.ok(middle.top > zone.safe.top && middle.bottom < zone.captionBand.top);
  assert.ok(style.captionBandAt(zone, "top").top < middle.top);
});
