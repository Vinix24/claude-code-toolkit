// Screen demos without an install: formats and layouts, the reframing crop, the zoom
// keyframes, the cursor track, the safety rules, the props builder and the cursor log
// reader. Pure functions, so these tests need no npm install.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { TEMPLATE, tempDir } from "./helpers.mjs";

const engine = (...parts) => import(pathToFileURL(path.join(TEMPLATE, "src", "engine", ...parts)).href);
const formats = await engine("model", "formats.mjs");
const { SCREEN_LAYOUTS, fitStage, cropWindow, fitScale } = await engine("model", "reframe.mjs");
const { ZOOM_DEFAULTS, zoomKeyframes, zoomAt, targetPlan } = await engine("model", "zoom.mjs");
const { buildCursorTrack, cursorAt, simplifyPath, ripplesAt, pressAt } = await engine("model", "cursor.mjs");
const safety = await engine("model", "safety.mjs");
const { buildScreenDemo, screenTimeline, frameOfRecording, LABEL_LEAD, NAVIGATION_HOLD } = await engine("model", "screen-props.mjs");
const { cubicBezier } = await engine("model", "ease.mjs");
const { readCursorLog, parseRegion } = await engine("cli", "lib", "desktop.mjs");

const close = (actual, expected, message, eps = 1e-6) => assert.ok(Math.abs(actual - expected) < eps, `${message}: ${actual} vs ${expected}`);
const SOURCE = { width: 1920, height: 1080 };
const stageOf = (format) => fitStage(SCREEN_LAYOUTS[format].stage, SOURCE);

// ---------------------------------------------------------------- formats and layouts

test("screen demos add 16:9 with its own safe zone and leave the explainer formats alone", () => {
  assert.deepEqual(Object.keys(formats.SCREEN_FORMATS), ["16x9", "4x5", "9x16"]);
  assert.deepEqual(
    Object.values(formats.SCREEN_FORMATS).map((f) => [f.width, f.height]),
    [
      [1920, 1080],
      [1080, 1350],
      [1080, 1920],
    ],
  );
  assert.equal(formats.screenFormatOf(1920, 1080), "16x9");
  assert.equal(formats.formatOf(1920, 1080), null, "the explainer still has no 16:9 format");
  assert.deepEqual(Object.keys(formats.FORMATS), ["4x5", "9x16"]);
  assert.equal(formats.safeZoneOf(1920, 1080), formats.LANDSCAPE_SAFE_ZONE);
  assert.equal(formats.safeZoneOf(1080, 1920), formats.SAFE_ZONES["9x16"]);
  assert.equal(formats.safeZoneOf(800, 600), null);
});

test("every stage fits its frame and every label sits inside the safe zone, on its centre", () => {
  for (const format of formats.SCREEN_FORMAT_NAMES) {
    const { width, height } = formats.SCREEN_FORMATS[format];
    const zone = formats.SCREEN_SAFE_ZONES[format];
    const { stage, label } = SCREEN_LAYOUTS[format];
    assert.ok(stage.left >= 0 && stage.top >= 0 && stage.left + stage.width <= width && stage.top + stage.height <= height, `${format} stage`);
    assert.ok(label.bottom <= zone.safe.bottom && label.bottom - label.fontSize * 2 >= zone.safe.top, `${format} label bottom`);
    assert.equal(label.centerX, zone.centerX, `${format} label centre`);
    assert.ok(label.centerX - label.maxWidth / 2 >= zone.safe.left - 1 && label.centerX + label.maxWidth / 2 <= zone.safe.right + 1, `${format} label width`);
  }
  const wide = SCREEN_LAYOUTS["16x9"].stage;
  close(wide.width / wide.height, 16 / 9, "the 16:9 stage keeps the recording's shape", 1e-3);
  const feed = SCREEN_LAYOUTS["4x5"];
  assert.ok(feed.label.bottom - feed.label.fontSize * 2.2 > feed.stage.top + feed.stage.height, "in 4:5 the label sits below the stage");
  const reel = SCREEN_LAYOUTS["9x16"];
  assert.ok(reel.label.bottom <= formats.SAFE_ZONES["9x16"].captionBand.bottom, "in 9:16 the label sits in the caption band");
});

test("fitStage covers with a landscape recording and contains a phone recording", () => {
  assert.deepEqual(stageOf("16x9"), { ...SCREEN_LAYOUTS["16x9"].stage, fit: "cover" });
  assert.deepEqual(stageOf("4x5"), { ...SCREEN_LAYOUTS["4x5"].stage, fit: "cover" });
  const phone = fitStage(SCREEN_LAYOUTS["16x9"].stage, { width: 1080, height: 1920 });
  assert.equal(phone.fit, "contain");
  assert.equal(phone.height, 1008);
  assert.equal(phone.width, 567);
  assert.equal(phone.left, 64 + Math.round((1792 - 567) / 2));
  const forced = fitStage(SCREEN_LAYOUTS["4x5"].stage, SOURCE, "contain");
  assert.equal(forced.width, 960);
  assert.equal(forced.height, 540);
});

// ---------------------------------------------------------------- the reframing crop

test("the crop shows the whole recording in 16:9 at rest and zooms to the corner without empty space", () => {
  const stage = stageOf("16x9");
  const rest = cropWindow({ source: SOURCE, stage, scale: 1, focus: { x: 1784, y: 58 } });
  close(rest.x, 0, "x");
  close(rest.y, 0, "y");
  close(rest.width, 1920, "width");
  close(rest.height, 1080, "height");
  close(rest.k, 1792 / 1920, "k");
  const corner = cropWindow({ source: SOURCE, stage, scale: 1.5, focus: { x: 1784, y: 58 } });
  close(corner.width, 1280, "zoomed width");
  close(corner.x, 640, "clamped to the right edge");
  close(corner.y, 0, "clamped to the top");
  close(corner.tx, -640 * corner.k, "translation");
});

test("in 4:5 and 9:16 the crop is a window that follows the focus", () => {
  for (const format of ["4x5", "9x16"]) {
    const stage = stageOf(format);
    const left = cropWindow({ source: SOURCE, stage, scale: 1, focus: { x: 10, y: 540 } });
    close(left.width, 1080, `${format}: the window at rest is as wide as the recording is high`, 1e-6);
    close(left.x, 0, `${format}: left edge`);
    const middle = cropWindow({ source: SOURCE, stage, scale: 1, focus: { x: 960, y: 540 } });
    close(middle.x, 420, `${format}: centred`);
    const right = cropWindow({ source: SOURCE, stage, scale: 1, focus: { x: 1900, y: 540 } });
    close(right.x, 840, `${format}: right edge`);
    const zoomed = cropWindow({ source: SOURCE, stage, scale: 1.7, focus: { x: 1416, y: 313 } });
    close(zoomed.width, 1080 / 1.7, `${format}: zoomed width`, 1e-6);
    close(zoomed.x, 1416 - 1080 / 3.4, `${format}: zoomed x`, 1e-6);
    close(zoomed.y, 0, `${format}: zoomed y stops at the top edge`, 1e-6);
  }
});

test("the focus point always stays in view and lands mid-stage when it can", () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const format of formats.SCREEN_FORMAT_NAMES) {
    const stage = stageOf(format);
    for (let i = 0; i < 300; i++) {
      const focus = { x: rand() * 1920, y: rand() * 1080 };
      const scale = 1 + rand() * 1.5;
      const crop = cropWindow({ source: SOURCE, stage, scale, focus });
      assert.ok(focus.x >= crop.x - 1e-6 && focus.x <= crop.x + crop.width + 1e-6, `${format} x in view`);
      assert.ok(focus.y >= crop.y - 1e-6 && focus.y <= crop.y + crop.height + 1e-6, `${format} y in view`);
      assert.ok(crop.x >= -1e-6 && crop.y >= -1e-6 && crop.x + crop.width <= 1920 + 1e-6 && crop.y + crop.height <= 1080 + 1e-6, `${format} no empty space`);
      const free = focus.x > crop.width / 2 && focus.x < 1920 - crop.width / 2;
      if (free) {
        close(focus.x * crop.k + crop.tx, stage.width / 2, `${format} focus on the stage centre`, 1e-6);
      }
    }
  }
});

test("fitScale limits the zoom so a box fits, per format", () => {
  const field = { width: 812, height: 49 };
  assert.ok(fitScale(SOURCE, stageOf("16x9"), field) > 1.9, "a wide field still zooms in 16:9");
  assert.ok(fitScale(SOURCE, stageOf("4x5"), field) < ZOOM_DEFAULTS.minScale, "but not in the square stage");
  assert.equal(fitScale(SOURCE, stageOf("4x5"), null), Infinity);
});

// ---------------------------------------------------------------- zoom keyframes

const viewOf = (format) => ({ source: SOURCE, stage: stageOf(format) });
const button = { t: 5, x: 600, y: 300, box: { x: 560, y: 280, width: 80, height: 40 }, point: { x: 602, y: 301 } };

test("one click: ease in before it, hold after it, ease out", () => {
  const o = ZOOM_DEFAULTS;
  const keys = zoomKeyframes([button], viewOf("16x9"), { scale: 1.6 });
  assert.deepEqual(
    keys.map((k) => [Number(k.t.toFixed(6)), Number(k.scale.toFixed(6))]),
    [
      [5 - o.lead - o.easeIn, 1],
      [5 - o.lead, 1.6],
      [5 + o.hold, 1.6],
      [5 + o.hold + o.easeOut, 1],
    ],
  );
  assert.deepEqual(zoomAt(keys, 0), { scale: 1, x: 600, y: 300 });
  close(zoomAt(keys, 5).scale, 1.6, "full at the click");
  close(zoomAt(keys, 10).scale, 1, "out afterwards");
  let last = 1;
  for (let t = 5 - o.lead - o.easeIn; t <= 5 - o.lead; t += 0.02) {
    const { scale } = zoomAt(keys, t);
    assert.ok(scale >= last - 1e-9, "zooming in never goes back");
    last = scale;
  }
  const quarter = zoomAt(keys, 5 - o.lead - o.easeIn * 0.75).scale;
  const threeQuarter = zoomAt(keys, 5 - o.lead - o.easeIn * 0.25).scale;
  assert.ok(quarter - 1 < 1.6 - threeQuarter + 0.25, "eased: slow at the start");
});

test("a target can hold its zoom shorter, such as a click that loads another page", () => {
  const keys = zoomKeyframes([{ ...button, hold: 0.2 }], viewOf("16x9"), { scale: 1.6 });
  close(zoomAt(keys, 5.2).scale, 1.6, "full until the short hold ends");
  close(zoomAt(keys, 5.2 + ZOOM_DEFAULTS.easeOut).scale, 1, "out right after");
  const events = { ...webEvents, steps: [{ ...webEvents.steps[0], navigated: true }] };
  assert.equal(buildScreenDemo({ events, demo: demoDefaults, src: "a.mp4" }).targets[0].hold, NAVIGATION_HOLD);
  assert.equal(buildScreenDemo({ events: webEvents, demo: demoDefaults, src: "a.mp4" }).targets[0].hold, undefined);
});

test("typing holds the zoom until the typing ends", () => {
  const keys = zoomKeyframes([{ ...button, until: 9 }], viewOf("16x9"), { scale: 1.5 });
  close(zoomAt(keys, 9 + ZOOM_DEFAULTS.hold).scale, 1.5, "still full after the last key");
  close(zoomAt(keys, 9 + ZOOM_DEFAULTS.hold + ZOOM_DEFAULTS.easeOut).scale, 1, "out after the hold");
});

test("clicks close together pan at zoom; clicks far apart zoom out and in", () => {
  const second = { t: 6.4, x: 1400, y: 700, box: { x: 1380, y: 680, width: 40, height: 40 } };
  const chained = zoomKeyframes([button, second], viewOf("16x9"), { scale: 1.6 });
  for (let t = 5; t <= 6.4; t += 0.05) {
    assert.ok(zoomAt(chained, t).scale > 1.55, `chained: still zoomed at ${t.toFixed(2)}`);
  }
  const atSecond = zoomAt(chained, 6.4 - ZOOM_DEFAULTS.lead);
  assert.deepEqual([atSecond.x, atSecond.y], [1400, 700], "the pan ends on the second target before its click");

  const far = { ...second, t: 12 };
  const apart = zoomKeyframes([button, far], viewOf("16x9"), { scale: 1.6 });
  close(zoomAt(apart, 9).scale, 1, "back to the full view between them");
  const before = zoomAt(apart, 12 - ZOOM_DEFAULTS.lead - ZOOM_DEFAULTS.easeIn);
  assert.deepEqual([before.scale, before.x, before.y], [1, 1400, 700], "the camera is on the next target before zooming in");
  for (const keys of [chained, apart]) {
    for (let i = 1; i < keys.length; i++) {
      assert.ok(keys[i].t >= keys[i - 1].t, "keyframes are in time order");
    }
  }
});

test("zoom can be turned off per target; such a target still steers the camera", () => {
  const keys = zoomKeyframes([{ ...button, zoom: false }], viewOf("4x5"));
  assert.ok(keys.every((k) => k.scale === 1));
  assert.deepEqual(zoomAt(keys, 5), { scale: 1, x: 600, y: 300 });
  assert.deepEqual(zoomAt([], 3), { scale: 1, x: null, y: null });
});

test("a factor per target is used, limited by the box and the maximum", () => {
  const o = { ...ZOOM_DEFAULTS };
  assert.equal(targetPlan({ ...button, scale: 2.2 }, viewOf("16x9"), o).scale, 2.2);
  assert.equal(targetPlan({ ...button, scale: 9 }, viewOf("16x9"), o).scale, o.maxScale);
  const big = { t: 1, x: 960, y: 540, box: { x: 200, y: 100, width: 1500, height: 900 } };
  assert.equal(targetPlan(big, viewOf("16x9"), o).scale, 1, "a box too big to zoom on and no click point: no zoom");
  const field = { t: 1, x: 1418, y: 309, box: { x: 1012, y: 285, width: 812, height: 49 }, point: { x: 1140, y: 310 } };
  assert.deepEqual(targetPlan(field, viewOf("4x5"), { ...o, scale: 1.7 }), { scale: 1.7, x: 1140, y: 310 }, "a wide field is framed around the click");
  assert.deepEqual(targetPlan(field, viewOf("16x9"), { ...o, scale: 1.5 }), { scale: 1.5, x: 1418, y: 309 }, "and framed whole where it fits");
});

test("a wide box without zoom is shown from its start, keeping the click point in view", () => {
  const o = { ...ZOOM_DEFAULTS };
  const article = { t: 1, x: 918, y: 578, box: { x: 358, y: 76, width: 1120, height: 1004 }, point: { x: 918, y: 563 }, zoom: false };
  const plan = targetPlan(article, viewOf("4x5"), o);
  assert.equal(plan.scale, 1);
  const crop = cropWindow({ source: SOURCE, stage: stageOf("4x5"), scale: 1, focus: plan });
  assert.ok(crop.x < 358 && crop.x > 300, `the window starts just left of the article (${crop.x.toFixed(1)})`);
  assert.ok(918 < crop.x + crop.width, "the mouse stays in view");
  const farRight = { ...article, point: { x: 1460, y: 563 } };
  const shifted = cropWindow({ source: SOURCE, stage: stageOf("4x5"), scale: 1, focus: targetPlan(farRight, viewOf("4x5"), o) });
  assert.ok(1460 < shifted.x + shifted.width, "a click near the far end pulls the window along");
  const narrow = { ...button, zoom: false };
  assert.deepEqual(targetPlan(narrow, viewOf("4x5"), o), { scale: 1, x: 600, y: 300 }, "a box that fits stays centred");
});

test("cubicBezier matches the curve's end points and is monotonic", () => {
  const ease = cubicBezier(0.45, 0, 0.2, 1);
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  let last = 0;
  for (let t = 0.01; t < 1; t += 0.01) {
    assert.ok(ease(t) >= last);
    last = ease(t);
  }
});

// ---------------------------------------------------------------- cursor

test("simplifyPath keeps the ends and drops points on a straight line", () => {
  const line = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, y: i * 5 }));
  assert.deepEqual(simplifyPath(line, 2), [line[0], line[19]].map((p) => ({ x: p.x, y: p.y })));
  const corner = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 100, y: 100 }];
  assert.deepEqual(simplifyPath(corner, 2), [corner[0], corner[2], corner[4]]);
});

test("the cursor rests, moves eased, and is exactly on the click at the click", () => {
  const samples = [{ t: 0, x: 100, y: 100 }, { t: 1, x: 100, y: 100 }];
  for (let i = 1; i <= 30; i++) {
    samples.push({ t: 1 + i / 30, x: 100 + i * 20, y: 100 + i * 10 });
  }
  samples.push({ t: 3, x: 700, y: 400 });
  const clicks = [{ t: 2.4, x: 700, y: 400 }];
  const track = buildCursorTrack(samples, clicks);
  assert.deepEqual(cursorAt(track, -1), { x: 100, y: 100 });
  assert.deepEqual(cursorAt(track, 0.5), { x: 100, y: 100 });
  const atClick = cursorAt(track, 2.4);
  close(atClick.x, 700, "x at the click", 1e-6);
  close(atClick.y, 400, "y at the click", 1e-6);
  assert.deepEqual(cursorAt(track, 5), { x: 700, y: 400 });
  const xs = [];
  for (let t = 1; t <= 2; t += 1 / 60) {
    xs.push(cursorAt(track, t).x);
  }
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] >= xs[i - 1] - 1e-6, "moves one way");
  }
  const steps = xs.slice(1).map((x, i) => x - xs[i]);
  const middle = steps[Math.floor(steps.length / 2)];
  assert.ok(steps[0] < middle / 3 && steps[steps.length - 1] < middle / 3, "slow at both ends, fast in the middle");
  assert.equal(cursorAt(buildCursorTrack([]), 1), null, "no log, no cursor");
});

test("a jittery 30 Hz log comes out smooth and close to the real path", () => {
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const samples = [];
  for (let i = 0; i <= 60; i++) {
    samples.push({ t: i / 30, x: 200 + i * 12 + (rand() - 0.5) * 6, y: 300 + Math.sin(i / 10) * 80 + (rand() - 0.5) * 6 });
  }
  const track = buildCursorTrack(samples, []);
  const points = [];
  for (let f = 0; f <= 120; f++) {
    const p = cursorAt(track, f / 60);
    const nearest = Math.min(...samples.map((s) => Math.hypot(s.x - p.x, s.y - p.y)));
    assert.ok(nearest < 20, `stays near the logged path (${nearest.toFixed(1)} px off)`);
    points.push(p);
  }
  const steps = points.slice(1).map((p, i) => ({ x: p.x - points[i].x, y: p.y - points[i].y }));
  let jerk = 0;
  for (let i = 1; i < steps.length; i++) {
    jerk = Math.max(jerk, Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y));
  }
  const raw = samples.slice(2).map((s, i) => Math.hypot(s.x - 2 * samples[i + 1].x + samples[i].x, s.y - 2 * samples[i + 1].y + samples[i].y));
  assert.ok(jerk < 2.5, `speed changes gradually from frame to frame (largest change ${jerk.toFixed(2)} px)`);
  assert.ok(Math.max(...raw) > jerk * 2, "much smoother than the raw log");
});

test("click ripples and the press last a moment after the click", () => {
  const clicks = [{ t: 2, x: 10, y: 20 }];
  assert.deepEqual(ripplesAt(clicks, 1.9), []);
  assert.equal(ripplesAt(clicks, 2)[0].progress, 0);
  assert.ok(ripplesAt(clicks, 2.3)[0].progress > 0.5);
  assert.deepEqual(ripplesAt(clicks, 2.6), []);
  assert.equal(pressAt(clicks, 2), 1);
  assert.equal(pressAt(clicks, 2.4), 0);
  assert.equal(pressAt(clicks, 1.5), 0);
});

// ---------------------------------------------------------------- safety

test("payment, final-action and secret-field words are found as whole words, in English and Dutch", () => {
  assert.equal(safety.paymentWord(["Buy now"]), "buy now");
  assert.equal(safety.paymentWord(["Nu afrekenen"]), "afrekenen");
  assert.equal(safety.paymentWord(["#checkout-button"]), "checkout");
  assert.equal(safety.paymentWord(["Upgrade guide", "Payments overview docs"]), null);
  assert.equal(safety.finalWord(["Send invoice"]), "send");
  assert.equal(safety.finalWord(["Publiceer bericht"]), "publiceer");
  assert.equal(safety.finalWord(["deleteButton"]), "delete");
  assert.equal(safety.finalWord(["Sendmail docs", "Posts", "Next", "Reposted"]), null);
  assert.equal(safety.secretFieldWord(["#password"]), "password");
  assert.equal(safety.secretFieldWord(["Wachtwoord"]), "wachtwoord");
  assert.equal(safety.secretFieldWord(["Search the docs"]), null);
});

test("secret-looking text is refused; ordinary text passes", () => {
  assert.match(safety.secretTextReason("4111 1111 1111 1111"), /card number/);
  assert.match(safety.secretTextReason("NL91ABNA0417164300"), /IBAN/);
  assert.match(safety.secretTextReason("sk-proj-abcdefghijklmnop1234"), /API key/);
  assert.match(safety.secretTextReason("aB3dE5gH7jK9mN1pQ3sT5vW7yZ"), /token/);
  for (const text of ["interpolate", "Acme Ltd", "useCurrentFrame", "Order 12345", "jane.doe@example.com"]) {
    assert.equal(safety.secretTextReason(text), null, text);
  }
});

test("classifyAction refuses payments and login forms and flags final actions", () => {
  const plain = { texts: ["Next"], submitsForm: false };
  assert.equal(safety.classifyAction(plain).kind, null);
  assert.equal(safety.classifyAction({ texts: ["Pay €20"] }).kind, "payment");
  assert.equal(safety.classifyAction({ texts: ["Continue"], href: "https://shop.example.com/checkout" }).kind, "payment");
  assert.equal(safety.classifyAction({ texts: ["Log in"], submitsForm: true, passwordForm: true }).kind, "credentials");
  assert.equal(safety.classifyAction({ texts: ["Search"], submitsForm: true, searchForm: true }).kind, null);
  assert.equal(safety.classifyAction({ texts: ["Save"], submitsForm: true, searchForm: false }).kind, "final");
  assert.equal(safety.classifyAction({ texts: ["Delete"] }).kind, "final");
  assert.equal(safety.classifyAction({ texts: ["I agree"], submitsForm: false, formText: "Subscribe" }).kind, null, "a checkbox in a form is not its submit");
  assert.equal(safety.classifyAction({ texts: ["Go"], submitsForm: true, formAction: "/payment" }).kind, "payment");
});

// ---------------------------------------------------------------- props

const webEvents = {
  version: 1,
  source: "web",
  video: "recording.mp4",
  width: 1920,
  height: 1080,
  duration: 20,
  start: 1.5,
  end: 19.5,
  cursor: [{ t: 1.5, x: 960, y: 540 }],
  clicks: [{ t: 4, x: 600, y: 300 }],
  steps: [
    { index: 0, action: "click", start: 2, t: 4, end: 4.3, label: "Open the menu", box: { x: 560, y: 280, width: 80, height: 40 }, point: { x: 600, y: 300 } },
    { index: 1, action: "hover", start: 5, t: 5.5, end: 6, box: { x: 900, y: 500, width: 100, height: 40 }, point: { x: 950, y: 520 } },
    { index: 2, action: "type", start: 7, t: 8, end: 10, label: "Type a name", box: { x: 100, y: 100, width: 400, height: 40 }, point: { x: 180, y: 120 } },
    { index: 3, action: "click", start: 11, t: 12, end: 12.2, box: { x: 10, y: 10, width: 20, height: 20 }, point: { x: 20, y: 20 }, zoom: false },
    { index: 4, action: "scroll", start: 13, t: 13, end: 14, label: "Scroll", box: null, point: null },
  ],
  blur: [{ x: 1, y: 2, width: 3, height: 4 }],
};
const demoDefaults = {
  lang: "en",
  fps: 30,
  fit: "auto",
  titleSeconds: 3,
  closingSeconds: 4,
  zoom: { enabled: true },
  cursor: { enabled: true, size: 1 },
  labels: [],
  labelNumbers: true,
  blur: [],
};

test("buildScreenDemo: clicks and typing zoom, other targets steer, labels run until the next one", () => {
  const data = buildScreenDemo({ events: webEvents, demo: demoDefaults, src: "screen-recordings/x.mp4" });
  assert.deepEqual(data.video, { src: "screen-recordings/x.mp4", width: 1920, height: 1080, start: 1.5, end: 19.5 });
  assert.deepEqual(
    data.targets.map((t) => [t.t, t.zoom, t.until]),
    [
      [4, true, 4],
      [5.5, false, 6],
      [8, true, 10],
      [12, false, 12],
    ],
  );
  assert.deepEqual(data.targets[0].point, { x: 600, y: 300 });
  assert.deepEqual(
    data.labels,
    [
      { text: "Open the menu", from: 2, to: 7, number: 1 },
      { text: "Type a name", from: 7, to: 13, number: 2 },
      { text: "Scroll", from: 13, to: 19.5, number: 3 },
    ],
  );
  assert.equal(data.cursorEnabled, true);
  assert.deepEqual(data.blur, webEvents.blur);
  assert.equal(data.title, undefined);
});

test("buildScreenDemo: trim, no zoom, no numbers, no cursor log", () => {
  const data = buildScreenDemo({
    events: { ...webEvents, cursor: [] },
    demo: { ...demoDefaults, trim: { start: 3, end: 11 }, zoom: { enabled: false }, labelNumbers: false, blur: [{ x: 5, y: 5, width: 5, height: 5, from: 1 }] },
    src: "a.mp4",
  });
  assert.deepEqual([data.video.start, data.video.end], [3, 11]);
  assert.ok(data.targets.every((t) => t.zoom === false), "zoom off everywhere, the targets still steer");
  assert.deepEqual(data.labels.map((l) => [l.from, l.to, l.number]), [[3, 7, null], [7, 11, null]]);
  assert.equal(data.cursorEnabled, false);
  assert.equal(data.blur.length, 2);
});

test("buildScreenDemo: desktop labels hang on clicks and can switch a click's zoom off", () => {
  const events = {
    ...webEvents,
    source: "desktop",
    clicks: [{ t: 3, x: 100, y: 100 }, { t: 7, x: 200, y: 200 }],
    steps: [
      { index: 0, action: "click", start: 3, t: 3, end: 3, box: null, point: { x: 100, y: 100 } },
      { index: 1, action: "click", start: 7, t: 7, end: 7, box: null, point: { x: 200, y: 200 } },
    ],
  };
  const data = buildScreenDemo({
    events,
    demo: { ...demoDefaults, labels: [{ text: "First", click: 0 }, { text: "Second", click: 1, zoom: false }, { text: "Ghost", click: 9 }] },
    src: "a.mp4",
  });
  assert.deepEqual(data.labels.map((l) => [l.text, l.from, l.to]), [["First", 3 - LABEL_LEAD, 7 - LABEL_LEAD], ["Second", 7 - LABEL_LEAD, 19.5]]);
  assert.deepEqual(data.targets.map((t) => t.zoom), [true, false]);
});

test("the screen timeline adds the cards, and recording seconds map to frames", () => {
  const data = { video: { start: 2, end: 12 }, title: { title: "x" }, titleSeconds: 3, closing: { text: "y", url: "a.com" }, closingSeconds: 4 };
  assert.deepEqual(screenTimeline(data, 30), { title: 90, body: 300, closing: 120, total: 510 });
  assert.deepEqual(screenTimeline({ ...data, title: undefined, closing: undefined }, 60), { title: 0, body: 600, closing: 0, total: 600 });
  assert.equal(frameOfRecording(data, 30, 2), 90);
  assert.equal(frameOfRecording(data, 30, 7), 240);
});

// ---------------------------------------------------------------- desktop

test("the cursor log becomes samples and clicks in recording pixels and seconds", () => {
  const dir = tempDir("cursorlog");
  try {
    const file = path.join(dir, "cursor.ndjson");
    const lines = [
      { kind: "info", backend: "test", buttons: true },
      [999.5, 150, 120, 0],
      [1000.1, 150, 120, 0],
      [1000.2, 160, 125, 1],
      [1000.25, 160, 125, 1],
      [1000.3, 160, 125, 0],
      [1000.4, 5, 5, 1],
      [1000.5, 300, 200, 0],
    ];
    fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    const result = readCursorLog(file, { videoStart: 1000, origin: { x: 100, y: 100 }, scale: 2, crop: { x: 40, y: 20, width: 600, height: 400 }, width: 600, height: 400 });
    assert.equal(result.loggerInfo.backend, "test");
    assert.deepEqual(result.cursor[0], { t: 0.1, x: 60, y: 20 }, "samples before the video starts are dropped; points are scaled and cropped");
    assert.deepEqual(result.clicks, [{ t: 0.2, x: 80, y: 30 }], "one click per press; a press outside the recorded area is dropped");
    assert.equal(result.cursor.length, 6);
    assert.deepEqual(readCursorLog(path.join(dir, "missing.ndjson"), { videoStart: 0, origin: { x: 0, y: 0 }, scale: 1, crop: null, width: 1, height: 1 }), {
      cursor: [],
      clicks: [],
      loggerInfo: null,
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("--region is checked", () => {
  assert.deepEqual(parseRegion("100, 80, 1280, 800"), { x: 100, y: 80, width: 1280, height: 800 });
  assert.equal(parseRegion(undefined), null);
  for (const bad of ["1,2,3", "a,b,c,d", "0,0,8,8", "-1,0,100,100"]) {
    assert.throws(() => parseRegion(bad), /--region/);
  }
});

const python = ["python3", "python"].find((p) => spawnSync(p, ["--version"]).status === 0);

test("the cursor logger answers probe with JSON", { skip: python ? false : "no Python on PATH" }, () => {
  const result = spawnSync(python, ["-I", path.join(TEMPLATE, "src", "engine", "cli", "cursor_logger.py"), "probe"], { encoding: "utf8" });
  const report = JSON.parse(result.stdout.trim());
  assert.ok("backend" in report && "position" in report && "buttons" in report && Array.isArray(report.displays));
  if (report.position) {
    assert.equal(result.status, 0);
    assert.ok(report.displays.length > 0);
  } else {
    assert.equal(result.status, 3);
    assert.ok(report.reason);
  }
});
