// Formats, safe zones and caption defaults. Pure data, so no install is needed.

import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { TEMPLATE } from "./helpers.mjs";

const formats = await import(pathToFileURL(path.join(TEMPLATE, "src", "engine", "model", "formats.mjs")).href);
const timeline = await import(pathToFileURL(path.join(TEMPLATE, "src", "engine", "model", "timeline.mjs")).href);
const url = await import(pathToFileURL(path.join(TEMPLATE, "src", "engine", "model", "url.mjs")).href);

test("9:16 uses the combined Instagram, Shorts and TikTok safe zone, centred on x 502", () => {
  const zone = formats.SAFE_ZONES["9x16"];
  assert.deepEqual(zone.safe, { left: 65, top: 269, right: 940, bottom: 1248 });
  assert.equal(zone.centerX, 502);
  assert.equal(Math.floor((zone.safe.left + zone.safe.right) / 2), 502, "502.5, written as 502 in the style guide");
  assert.deepEqual(zone.captionBand, { top: 1050, bottom: 1200 });
  assert.equal(zone.captionBandDefault, true);
  assert.deepEqual(zone.captions, { fontSize: 64, minFontSize: 52, maxWidth: 820, maxLines: 2, maxWordsPerPage: 3 });
});

test("4:5 keeps a 60 px margin and 140 px at the bottom, centred on x 540", () => {
  const zone = formats.SAFE_ZONES["4x5"];
  assert.deepEqual(zone.safe, { left: 60, top: 60, right: 1020, bottom: 1210 });
  assert.equal(zone.centerX, 540);
  assert.equal(1350 - zone.safe.bottom, 140);
  assert.equal(zone.captionBandDefault, false);
  assert.equal(zone.captions.maxWordsPerPage, 5);
});

test("caption pages default to 3 words in 9:16 and 5 words in 4:5", () => {
  assert.equal(formats.defaultMaxWordsPerPage("9x16"), 3);
  assert.equal(formats.defaultMaxWordsPerPage("4x5"), 5);
});

test("formats are recognised by size, 30 fps is the default and 60 is supported", () => {
  assert.equal(formats.formatOf(1080, 1350), "4x5");
  assert.equal(formats.formatOf(1080, 1920), "9x16");
  assert.equal(formats.formatOf(1920, 1080), null);
  assert.equal(formats.DEFAULT_FPS, 30);
  assert.deepEqual([...formats.SUPPORTED_FPS], [30, 60]);
});

test("the storyboard timeline is the same length in seconds at 30 and 60 fps", () => {
  const scenes = [{ duration: 4.5 }, { duration: 7 }, { duration: 5.25 }];
  assert.equal(timeline.totalFrames(scenes, 30), 135 + 210 + 158);
  assert.equal(timeline.totalFrames(scenes, 60), 270 + 420 + 315);
  const items = timeline.buildTimeline(scenes, 30);
  assert.deepEqual(items.map((i) => i.from), [0, 135, 345]);
  assert.equal(timeline.settledFrame(items[0], 30), 135 - 1 - 11);
  assert.equal(timeline.settledFrame(items[2], 30), 345 + 158 - 1);
});

test("a URL on screen is broken up in its host only", () => {
  assert.equal(url.breakUrl("https://github.com/Vinix24/claude-code-toolkit/"), "github(.)com/Vinix24/claude-code-toolkit");
  assert.equal(url.breakUrl("example.co.uk/a.b"), "example(.)co(.)uk/a.b");
  assert.equal(url.looksLikeUrl("example.com"), true);
  assert.equal(url.looksLikeUrl("not a url"), false);
});
