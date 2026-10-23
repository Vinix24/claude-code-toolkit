// Builds the props of the ScreenDemo composition from events.json (what happened) and
// demo.json (how it should look). Plain JavaScript without dependencies, so the command
// line, the bundle and the tests share it. The result is validated with screenDemoSchema.

/** Actions that get a zoom unless the step says otherwise. Other steps with a target only steer the camera. */
export const ZOOM_BY_DEFAULT = Object.freeze({ click: true, type: true });

/** Seconds the zoom holds after a click that loaded another page: the old page is gone. */
export const NAVIGATION_HOLD = 0.2;

/** Seconds a desktop label anchored to a click shows before that click. */
export const LABEL_LEAD = 0.6;

const center = (/** @type {{x: number, y: number, width: number, height: number}} */ b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/**
 * @param {{events: import("./screen.mjs").ScreenEvents, demo: import("./screen.mjs").DemoSettings, src: string}} input
 * @returns {import("./screen.mjs").ScreenDemoData}
 */
export const buildScreenDemo = ({ events, demo, src }) => {
  const start = Math.max(0, Math.min(events.duration, demo.trim?.start ?? events.start));
  const end = Math.max(0, Math.min(events.duration, demo.trim?.end ?? events.end));

  /** @type {import("./screen.mjs").ScreenDemoData["targets"]} */
  const targets = [];
  for (const step of events.steps) {
    const choice = step.zoom ?? (step.action in ZOOM_BY_DEFAULT);
    const focus = step.box ? center(step.box) : step.point;
    if (!focus) {
      continue;
    }
    const until = step.action === "type" || step.action === "hover" ? Math.max(step.t, step.end) : step.t;
    targets.push({
      t: step.t,
      until,
      x: focus.x,
      y: focus.y,
      box: step.box ?? null,
      point: step.point ?? null,
      zoom: choice !== false,
      ...(typeof choice === "number" ? { scale: choice } : {}),
      ...(step.navigated ? { hold: NAVIGATION_HOLD } : {}),
    });
  }
  // A desktop label anchored to a click can switch that click's zoom off or set its factor.
  for (const label of demo.labels) {
    if (label.click === undefined || label.zoom === undefined) {
      continue;
    }
    const click = events.clicks[label.click];
    if (!click) {
      continue;
    }
    const at = targets.findIndex((target) => Math.abs(target.t - click.t) < 1e-3);
    const change = { zoom: label.zoom !== false, ...(typeof label.zoom === "number" ? { scale: label.zoom } : {}) };
    if (at === -1) {
      targets.push({ t: click.t, until: click.t, x: click.x, y: click.y, box: null, point: { x: click.x, y: click.y }, ...change });
    } else {
      targets[at] = { ...targets[at], ...change };
    }
  }
  targets.sort((a, b) => a.t - b.t);

  /** @type {{text: string, from: number, until?: number}[]} */
  const raw = [];
  for (const step of events.steps) {
    if (step.label) {
      raw.push({ text: step.label, from: step.start });
    }
  }
  for (const label of demo.labels) {
    const anchor = label.click !== undefined ? events.clicks[label.click] : undefined;
    if (label.click !== undefined && !anchor) {
      continue;
    }
    const from = label.at ?? Math.max(0, /** @type {{t: number}} */ (anchor).t - LABEL_LEAD);
    raw.push({ text: label.text, from, ...(label.until !== undefined ? { until: label.until } : {}) });
  }
  raw.sort((a, b) => a.from - b.from);
  const labels = raw
    .map((label, i) => {
      const next = raw[i + 1];
      const to = label.until ?? (next ? next.from : end);
      return { text: label.text, from: Math.max(start, label.from), to: Math.min(end, to) };
    })
    .filter((label) => label.to - label.from > 0.05)
    .map((label, i) => ({ ...label, number: demo.labelNumbers ? i + 1 : null }));

  return {
    video: { src, width: events.width, height: events.height, start, end },
    lang: demo.lang,
    fps: demo.fps,
    fit: demo.fit,
    ...(demo.title ? { title: demo.title } : {}),
    titleSeconds: demo.titleSeconds,
    ...(demo.closing ? { closing: demo.closing } : {}),
    closingSeconds: demo.closingSeconds,
    cursor: events.cursor,
    clicks: events.clicks,
    cursorEnabled: demo.cursor.enabled && events.cursor.length > 0,
    cursorSize: demo.cursor.size,
    targets: demo.zoom.enabled ? targets : targets.map((target) => ({ ...target, zoom: false })),
    zoom: { ...demo.zoom },
    labels,
    blur: [...events.blur, ...demo.blur],
  };
};

/**
 * Frames of the title card, the recording and the closing card.
 * @param {{video: {start: number, end: number}, title?: unknown, titleSeconds: number, closing?: unknown, closingSeconds: number}} demo
 * @param {number} fps
 */
export const screenTimeline = (demo, fps) => {
  const title = demo.title ? Math.round(demo.titleSeconds * fps) : 0;
  const body = Math.max(1, Math.round((demo.video.end - demo.video.start) * fps));
  const closing = demo.closing ? Math.round(demo.closingSeconds * fps) : 0;
  return { title, body, closing, total: title + body + closing };
};

/**
 * The frame of the composition that shows a moment of the recording.
 * @param {{video: {start: number}, title?: unknown, titleSeconds: number}} demo
 * @param {number} fps
 * @param {number} seconds  recording seconds
 */
export const frameOfRecording = (demo, fps, seconds) =>
  (demo.title ? Math.round(demo.titleSeconds * fps) : 0) + Math.round((seconds - demo.video.start) * fps);
