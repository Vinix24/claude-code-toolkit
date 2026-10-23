// The web walkthrough runner: plays steps.json in Chromium with Playwright, at a human pace,
// records the page with Playwright's recordVideo and logs what happened to events.json.
//
// Safety: the runner never pays, buys, logs in or types a secret. Before every click or
// Enter it reads the real element and refuses a payment, a purchase or a credential form,
// and stops before a final action (send, publish, delete and the like) unless the step has
// "confirmedByUser": true. When a walkthrough needs a logged-in session, the user logs in
// themselves in a visible browser window with a persistent profile inside the project.
//
// Timing: the recording starts before the first page. The runner shows a short green flash
// on a blank page and notes the wall clock; afterwards ffmpeg finds that flash in the video,
// which ties every logged moment to a time in the recording.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawnSync } from "node:child_process";
import { ROOT, Refusal, importEngine } from "./project.mjs";
import { probe, requireTools, runFfmpeg } from "./media.mjs";

const { classifyAction, secretFieldWord, PAYMENT_URL, SECRET_AUTOCOMPLETE } = await importEngine("model", "safety.mjs");

export const PLAYWRIGHT_VERSION = "1.63.0";

/** Where Playwright keeps its browsers, per platform. */
export const playwrightCache = () => {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) {
    return process.env.PLAYWRIGHT_BROWSERS_PATH;
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  }
  if (process.platform === "win32") {
    return path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
  }
  return path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"), "ms-playwright");
};

export const INSTALL_CHROMIUM =
  "npx playwright install chromium   (run in the project folder; downloads Playwright's Chromium, about 150 to 250 MB, into " +
  `${playwrightCache()})`;

export const loadPlaywright = async () => {
  try {
    return await import("playwright");
  } catch {
    throw new Refusal("Refused: Playwright is not installed in this project.", [
      `Run npm install in the project folder; package.json pins playwright ${PLAYWRIGHT_VERSION}.`,
    ]);
  }
};

/** Whether Playwright's Chromium is installed, and where. */
export const chromiumStatus = async () => {
  const { chromium } = await loadPlaywright();
  const executable = chromium.executablePath();
  return { executable, installed: fs.existsSync(executable) };
};

// ---------------------------------------------------------------- pacing

const PACES = {
  calm: { move: [0.5, 1.25], aim: [0.25, 0.4], key: [0.09, 0.16], after: [1.0, 1.4], scroll: 700 },
  normal: { move: [0.4, 1.0], aim: [0.15, 0.28], key: [0.06, 0.12], after: [0.7, 1.0], scroll: 900 },
  brisk: { move: [0.3, 0.7], aim: [0.08, 0.16], key: [0.04, 0.08], after: [0.4, 0.6], scroll: 1300 },
};

/** A small seeded random generator, so the same steps file moves the same way every run. */
const random = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const seedOf = (text) => {
  let h = 2166136261;
  for (const ch of text) {
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  }
  return h >>> 0;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

// ---------------------------------------------------------------- targets

/** A Playwright locator for a target of steps.json. */
export const locate = (page, target) => {
  let locator;
  if ("role" in target) {
    locator = page.getByRole(target.role, target.name === undefined ? {} : { name: target.name, exact: target.exact ?? false });
  } else if ("text" in target) {
    locator = page.getByText(target.text, { exact: target.exact ?? false });
  } else {
    locator = page.locator(target.selector);
  }
  return target.nth === undefined ? locator.first() : locator.nth(target.nth);
};

/** Whether two addresses show the same page; a change of #fragment only is the same page. */
const samePage = (a, b) => a.split("#")[0] === b.split("#")[0];

const describeTarget = (target) =>
  "role" in target ? `${target.role}${target.name ? ` "${target.name}"` : ""}` : "text" in target ? `text "${target.text}"` : `selector ${target.selector}`;

/** What the element under a click is, for the safety rules. Runs in the page. */
const clickFacts = (el) => {
  const text = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 200) : "");
  const clickable = el.closest("button, a, [role=button], [role=link], [role=menuitem], input, summary, label") ?? el;
  const form = clickable.closest("form") ?? clickable.form ?? null;
  const tag = clickable.tagName.toLowerCase();
  const type = (clickable.getAttribute("type") ?? "").toLowerCase();
  const submits = (tag === "button" && (type === "" || type === "submit") && !!form) || (tag === "input" && (type === "submit" || type === "image"));
  const submitter = form ? form.querySelector("button[type=submit], input[type=submit], button:not([type])") : null;
  const isSearch =
    !!form &&
    (form.getAttribute("role") === "search" ||
      !!form.querySelector("input[type=search]") ||
      /search|zoek/i.test(`${form.getAttribute("action") ?? ""} ${form.className ?? ""} ${form.id ?? ""}`));
  const anchor = clickable.closest("a");
  return {
    texts: [
      text(clickable.innerText),
      text(clickable.getAttribute("aria-label")),
      text(clickable.getAttribute("title")),
      text(clickable.value),
      text(clickable.getAttribute("name")),
      text(clickable.id),
    ],
    href: anchor ? anchor.href : "",
    submitsForm: submits,
    searchForm: isSearch,
    passwordForm: !!form && !!form.querySelector("input[type=password]"),
    formText: submitter ? text(submitter.innerText || submitter.value) : "",
    formAction: form ? text(form.getAttribute("action")) : "",
  };
};

/** What Enter would do on the focused element. Runs in the page. */
const enterFacts = () => {
  const el = document.activeElement;
  const text = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 200) : "");
  if (!el || el === document.body) {
    return { texts: [], submitsForm: false };
  }
  const form = el.closest("form");
  const tag = el.tagName.toLowerCase();
  if (tag === "button" || tag === "a" || el.getAttribute("role") === "button") {
    return null;
  }
  const submitter = form ? form.querySelector("button[type=submit], input[type=submit], button:not([type])") : null;
  const isSearch =
    !!form &&
    (form.getAttribute("role") === "search" ||
      !!form.querySelector("input[type=search]") ||
      (el.getAttribute("type") ?? "") === "search" ||
      /search|zoek/i.test(`${form.getAttribute("action") ?? ""} ${form.className ?? ""} ${form.id ?? ""}`));
  return {
    texts: [text(el.getAttribute("aria-label")), text(el.getAttribute("name")), text(el.id)],
    submitsForm: !!form && tag === "input",
    searchForm: isSearch,
    passwordForm: !!form && !!form.querySelector("input[type=password]"),
    formText: submitter ? text(submitter.innerText || submitter.value) : "",
    formAction: form ? text(form.getAttribute("action")) : "",
  };
};

/** The visible part of the page's article or main content, or null. Runs in the page. */
const contentBox = () => {
  const el = document.querySelector("article") ?? document.querySelector("main, [role=main]");
  if (!el) {
    return null;
  }
  const r = el.getBoundingClientRect();
  const left = Math.max(0, r.left);
  const right = Math.min(window.innerWidth, r.right);
  const top = Math.max(0, r.top);
  const bottom = Math.min(window.innerHeight, r.bottom);
  return right - left > 120 && bottom - top > 120 ? { x: left, y: top, width: right - left, height: bottom - top } : null;
};

/** What a field is, for the rule that secrets are never typed. Runs in the page. */
const fieldFacts = (el) => {
  const text = (v) => (typeof v === "string" ? v.trim().slice(0, 200) : "");
  const labels = el.labels ? [...el.labels].map((l) => text(l.innerText)) : [];
  return {
    type: (el.getAttribute("type") ?? "").toLowerCase(),
    autocomplete: text(el.getAttribute("autocomplete")),
    texts: [text(el.getAttribute("name")), text(el.id), text(el.getAttribute("placeholder")), text(el.getAttribute("aria-label")), ...labels],
  };
};

// ---------------------------------------------------------------- the run

class NeedsLogin extends Error {}

/**
 * Stops the run before a step, with what the user or Claude should do about it.
 * @param {number} index
 * @param {{kind: string, reason: string}} verdict
 */
const stopBefore = (index, verdict) => {
  if (verdict.kind === "final") {
    return new Refusal(`Stopped before step ${index + 1}: ${verdict.reason}.`, [
      "Nothing was recorded or saved.",
      `Ask the user whether this step may run. Only after their yes, add "confirmedByUser": true to steps[${index}].`,
    ]);
  }
  if (verdict.kind === "credentials") {
    return new Refusal(`Refused at step ${index + 1}: ${verdict.reason}.`, [
      "Nothing was recorded or saved.",
      'The runner never logs in or submits credentials. Add "login" to steps.json so the user logs in themselves.',
    ]);
  }
  return new Refusal(`Refused at step ${index + 1}: ${verdict.reason}.`, [
    "Nothing was recorded or saved.",
    "The runner never pays or buys, also not with confirmedByUser. Remove this step.",
  ]);
};

/** A style sheet that blurs the elements of the blur selectors, injected into every page. */
const blurScript = (selectors) => {
  const css = selectors.map((s) => `${s} { filter: blur(12px) !important; }`).join("\n");
  return `(() => {
    const css = ${JSON.stringify(css)};
    const add = () => {
      if (document.getElementById("__walkthrough_blur")) return;
      const style = document.createElement("style");
      style.id = "__walkthrough_blur";
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
    };
    if (document.documentElement) add();
    document.addEventListener("DOMContentLoaded", add);
  })();`;
};

const profileDirFor = (name) => path.join(ROOT, ".browser-profiles", name);

const prepareProfileDir = (dir) => {
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(path.dirname(dir), ".gitignore");
  if (!fs.existsSync(ignore)) {
    fs.writeFileSync(ignore, "# Browser profiles with your login sessions. Never commit these.\n*\n");
  }
};

const waitForEnter = () =>
  new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      return;
    }
    const rl = readline.createInterface({ input: process.stdin });
    rl.once("line", () => {
      rl.close();
      resolve("enter");
    });
  });

/**
 * Opens a visible browser with the walkthrough's persistent profile at the login page and
 * waits until the user has logged in: the check target shows, the user presses Enter in
 * the terminal, or closes the window. Never types anything itself.
 */
const loginPhase = async (chromium, walk, profileDir) => {
  prepareProfileDir(profileDir);
  console.error(`Opening a browser window at ${walk.login.url}.`);
  console.error("Log in there yourself. This tool never types passwords or codes.");
  console.error(
    walk.login.check
      ? `It continues by itself once ${describeTarget(walk.login.check)} shows${process.stdin.isTTY ? ", or press Enter here" : ""}, or close the window when you are done.`
      : `Close the window when you are done${process.stdin.isTTY ? ", or press Enter here" : ""}.`,
  );
  const context = await chromium.launchPersistentContext(profileDir, { headless: false, channel: "chromium", viewport: null });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(walk.login.url, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
  const closed = new Promise((resolve) => context.on("close", () => resolve("closed")));
  const checked = new Promise((resolve) => {
    if (!walk.login.check) {
      return;
    }
    const timer = setInterval(async () => {
      for (const p of context.pages()) {
        if (await locate(p, walk.login.check).isVisible().catch(() => false)) {
          clearInterval(timer);
          resolve("check");
          return;
        }
      }
    }, 1000);
    closed.then(() => clearInterval(timer));
  });
  const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), 10 * 60 * 1000));
  const how = await Promise.race([closed, checked, waitForEnter(), timeout]);
  await context.close().catch(() => {});
  if (how === "timeout") {
    throw new Refusal("Refused: nobody logged in within 10 minutes.", ["Run the walkthrough again when you are ready to log in."]);
  }
  console.error("Login window closed; the profile keeps the session.");
};

/** Finds the green sync flash in a video: its time in seconds from the first frame. */
export const findFlash = (video) => {
  const info = probe(video);
  const result = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-t", "20", "-i", video, "-vf", "crop=32:32:(iw-32)/2:(ih-32)/2,format=gbrp,showinfo", "-f", "null", "-"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const start = info.startTime ?? 0;
  for (const line of result.stderr.split("\n")) {
    const pts = /pts_time:\s*([\d.]+)/.exec(line);
    const mean = /mean:\[(\d+) (\d+) (\d+)/.exec(line);
    if (pts && mean) {
      const [g, b, r] = mean.slice(1).map(Number);
      if (g > 180 && b < 90 && r < 90) {
        return Number(pts[1]) - start;
      }
    }
  }
  return null;
};

/**
 * Plays a walkthrough and records it.
 * @param {{dir: string, name: string, walk: import("../../model/walkthrough.mjs").Walkthrough, headed?: boolean, forceLogin?: boolean}} input
 */
export const runWalkthrough = async ({ dir, name, walk, headed = false, forceLogin = false }) => {
  requireTools();
  const { chromium } = await loadPlaywright();
  if (!fs.existsSync(chromium.executablePath())) {
    throw new Refusal("Refused: Playwright's Chromium is not installed.", [`Install it with: ${INSTALL_CHROMIUM}`]);
  }
  const profileDir = walk.login ? profileDirFor(name) : null;
  if (profileDir && (forceLogin || !fs.existsSync(path.join(profileDir, "Default")))) {
    await loginPhase(chromium, walk, profileDir);
  }
  try {
    return await record({ chromium, dir, name, walk, headed, profileDir });
  } catch (err) {
    if (!(err instanceof NeedsLogin) || !profileDir) {
      throw err;
    }
    console.error(err.message);
    await loginPhase(chromium, walk, profileDir);
    try {
      return await record({ chromium, dir, name, walk, headed, profileDir });
    } catch (again) {
      if (again instanceof NeedsLogin) {
        throw new Refusal("Refused: the walkthrough still sees no logged-in session.", [
          `${describeTarget(walk.login.check)} did not show after the login. Check login.check in steps.json, or log in again with --login.`,
        ]);
      }
      throw again;
    }
  }
};

const record = async ({ chromium, dir, name, walk, headed, profileDir }) => {
  const work = path.join(dir, "work");
  const rawDir = path.join(work, "raw");
  fs.rmSync(rawDir, { recursive: true, force: true });
  fs.mkdirSync(rawDir, { recursive: true });

  const pace = PACES[walk.pace];
  const rand = random(walk.seed ?? seedOf(name));
  const between = (range) => range[0] + (range[1] - range[0]) * rand();
  const viewport = walk.viewport;
  const launch = { headless: !headed, channel: "chromium", args: ["--hide-scrollbars", "--force-color-profile=srgb"] };
  const contextOptions = { viewport, deviceScaleFactor: 1, recordVideo: { dir: rawDir, size: viewport } };

  let browser = null;
  let context;
  if (profileDir) {
    context = await chromium.launchPersistentContext(profileDir, { ...launch, ...contextOptions });
  } else {
    browser = await chromium.launch(launch);
    context = await browser.newContext(contextOptions);
  }
  const selectors = walk.blur.filter((b) => "selector" in b).map((b) => b.selector);
  if (selectors.length > 0) {
    await context.addInitScript({ content: blurScript(selectors) });
  }

  const page = context.pages()[0] ?? (await context.newPage());
  const video = page.video();
  const cursor = [];
  const clicks = [];
  const steps = [];
  let mouse = { x: viewport.width / 2, y: viewport.height / 2 };
  let keep = false;

  const moveTo = async (x, y) => {
    const from = { ...mouse };
    const dist = Math.hypot(x - from.x, y - from.y);
    cursor.push({ wall: Date.now(), x: from.x, y: from.y });
    if (dist < 1) {
      return;
    }
    const duration = Math.min(pace.move[1], Math.max(pace.move[0], pace.move[0] + dist / 2400)) * 1000;
    const bend = (rand() - 0.5) * 0.35 * dist;
    const nx = -(y - from.y) / dist;
    const ny = (x - from.x) / dist;
    const ctrl = { x: (from.x + x) / 2 + nx * bend, y: (from.y + y) / 2 + ny * bend };
    const begin = Date.now();
    const count = Math.max(8, Math.round((duration / 1000) * 60));
    for (let i = 1; i <= count; i++) {
      const u = easeInOut(i / count);
      const px = (1 - u) * (1 - u) * from.x + 2 * (1 - u) * u * ctrl.x + u * u * x;
      const py = (1 - u) * (1 - u) * from.y + 2 * (1 - u) * u * ctrl.y + u * u * y;
      await page.mouse.move(px, py);
      cursor.push({ wall: Date.now(), x: px, y: py });
      await sleep(begin + (duration * i) / count - Date.now());
    }
    mouse = { x, y };
  };

  const wheel = async (delta) => {
    const duration = (Math.abs(delta) / pace.scroll) * 1000;
    const ticks = Math.max(6, Math.round(duration / 30));
    const begin = Date.now();
    let done = 0;
    for (let i = 1; i <= ticks; i++) {
      const target = delta * easeInOut(i / ticks);
      await page.mouse.wheel(0, target - done);
      done = target;
      await sleep(begin + (duration * i) / ticks - Date.now());
    }
    await sleep(350);
  };

  /** The element's box, scrolled into view the way a person would: with the wheel. */
  const boxInView = async (locator, step, index) => {
    try {
      await locator.waitFor({ state: "visible", timeout: 15_000 });
    } catch {
      throw new Refusal(`Refused: step ${index + 1} found no visible ${describeTarget(step.target ?? step.to)}.`, [
        "Check the target in steps.json against the page, or add a wait step before it.",
      ]);
    }
    let box = await locator.boundingBox();
    const margin = Math.min(120, viewport.height * 0.12);
    if (box && (box.y < margin || box.y + box.height > viewport.height - margin)) {
      await wheel(Math.round(box.y + box.height / 2 - viewport.height / 2));
      box = await locator.boundingBox();
      if (box && (box.y < 0 || box.y + box.height > viewport.height)) {
        await locator.scrollIntoViewIfNeeded();
        await sleep(300);
        box = await locator.boundingBox();
      }
    }
    if (!box) {
      throw new Refusal(`Refused: step ${index + 1}: ${describeTarget(step.target ?? step.to)} has no size on the page.`, []);
    }
    return box;
  };

  const aimAt = (box) => ({
    x: box.x + box.width / 2 + (rand() - 0.5) * Math.min(box.width * 0.24, 40),
    y: box.y + box.height / 2 + (rand() - 0.5) * Math.min(box.height * 0.24, 10),
  });

  /** A text field is clicked near its start, where the typed text appears. */
  const aimAtField = (box) => ({
    x: box.x + Math.min(box.width * 0.3, 140) + (rand() - 0.5) * Math.min(box.width * 0.1, 16),
    y: box.y + box.height / 2 + (rand() - 0.5) * Math.min(box.height * 0.2, 8),
  });

  const settleLoad = async () => {
    await page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {});
  };

  let flashWall = 0;
  let startWall = 0;
  let endWall = 0;
  try {
    await page.setContent("<html><body style='margin:0;background:black'></body></html>");
    await sleep(600);
    flashWall = await page.evaluate(
      () =>
        new Promise((resolve) => {
          document.body.style.background = "rgb(0, 255, 0)";
          requestAnimationFrame(() => resolve(Date.now()));
        }),
    );
    await sleep(500);
    if (PAYMENT_URL.test(walk.url)) {
      throw new Refusal("Refused: the start address looks like a payment page.", []);
    }
    await page.goto(walk.url, { waitUntil: "load", timeout: 60_000 });
    await settleLoad();
    if (walk.login?.check) {
      const ok = await locate(page, walk.login.check)
        .waitFor({ state: "visible", timeout: 8_000 })
        .then(() => true)
        .catch(() => false);
      if (!ok) {
        throw new NeedsLogin(`Not logged in: ${describeTarget(walk.login.check)} does not show on ${walk.url}.`);
      }
    }
    await page.mouse.move(mouse.x, mouse.y);
    await sleep(700);
    startWall = Date.now() - 300;
    cursor.push({ wall: startWall, x: mouse.x, y: mouse.y });

    for (const [index, step] of walk.steps.entries()) {
      const entry = { index, action: step.action, start: Date.now(), t: 0, end: 0, box: null, point: null };
      if (step.label) entry.label = step.label;
      if ("zoom" in step && step.zoom !== undefined) entry.zoom = step.zoom;
      switch (step.action) {
        case "goto": {
          if (PAYMENT_URL.test(step.url)) {
            throw stopBefore(index, { kind: "payment", reason: "the address looks like a payment page" });
          }
          entry.t = Date.now();
          await page.goto(step.url, { waitUntil: "load", timeout: 60_000 });
          await settleLoad();
          break;
        }
        case "click": {
          const locator = locate(page, step.target);
          const box = await boxInView(locator, step, index);
          const point = aimAt(box);
          await moveTo(point.x, point.y);
          await sleep(between(pace.aim) * 1000);
          const verdict = classifyAction(await locator.evaluate(clickFacts));
          if (verdict.kind === "payment" || verdict.kind === "credentials" || (verdict.kind === "final" && !step.confirmedByUser)) {
            throw stopBefore(index, verdict);
          }
          const before = page.url();
          entry.t = Date.now();
          clicks.push({ wall: entry.t, x: point.x, y: point.y });
          await page.mouse.down();
          await sleep(70 + rand() * 50);
          await page.mouse.up();
          entry.box = box;
          entry.point = point;
          await sleep(250);
          await settleLoad();
          if (samePage(before, page.url()) === false) {
            entry.navigated = true;
          }
          break;
        }
        case "type": {
          const locator = locate(page, step.target);
          const box = await boxInView(locator, step, index);
          const field = await locator.evaluate(fieldFacts);
          const secretWord = secretFieldWord(field.texts);
          if (field.type === "password" || SECRET_AUTOCOMPLETE.test(field.autocomplete) || secretWord) {
            throw stopBefore(index, { kind: "credentials", reason: `the field is a password, code or card field${secretWord ? ` ("${secretWord}")` : ""}` });
          }
          const point = aimAtField(box);
          await moveTo(point.x, point.y);
          await sleep(between(pace.aim) * 1000);
          entry.t = Date.now();
          clicks.push({ wall: entry.t, x: point.x, y: point.y });
          await page.mouse.down();
          await sleep(70 + rand() * 50);
          await page.mouse.up();
          await sleep(200);
          if (step.clear) {
            await page.keyboard.press("ControlOrMeta+A");
            await page.keyboard.press("Backspace");
          }
          for (const ch of step.text) {
            await page.keyboard.type(ch);
            await sleep(between(pace.key) * 1000 * (ch === " " ? 1.6 : 1));
          }
          entry.box = box;
          entry.point = point;
          break;
        }
        case "hover": {
          const locator = locate(page, step.target);
          const box = await boxInView(locator, step, index);
          const point = aimAt(box);
          await moveTo(point.x, point.y);
          entry.t = Date.now();
          entry.box = box;
          entry.point = point;
          await sleep(500);
          break;
        }
        case "scroll": {
          if (step.by !== undefined) {
            // A person puts the mouse over the content before scrolling; so does the runner.
            // The visible part of the page's article or main element is the scroll step's box,
            // so in 4:5 and 9:16 the camera frames the content that scrolls.
            const content = await page.evaluate(contentBox);
            const area = content ?? { x: 0, y: 0, width: viewport.width, height: viewport.height };
            const middle = { x: area.x + area.width / 2 + (rand() - 0.5) * 100, y: area.y + area.height / 2 + (rand() - 0.5) * 80 };
            if (Math.hypot(mouse.x - middle.x, mouse.y - middle.y) > 200) {
              await moveTo(middle.x, middle.y);
              await sleep(150);
            }
            entry.t = Date.now();
            entry.point = { ...mouse };
            entry.box = content;
            await wheel(step.by);
          } else {
            entry.t = Date.now();
            entry.box = await boxInView(locate(page, step.to), step, index);
          }
          break;
        }
        case "wait": {
          entry.t = Date.now();
          await sleep(step.seconds * 1000);
          break;
        }
        case "press": {
          if (step.key === "Enter") {
            const facts = await page.evaluate(enterFacts);
            const verdict = facts ? classifyAction(facts) : { kind: null, reason: "" };
            if (verdict.kind === "payment" || verdict.kind === "credentials" || (verdict.kind === "final" && !step.confirmedByUser)) {
              throw stopBefore(index, verdict);
            }
          }
          const before = page.url();
          entry.t = Date.now();
          await page.keyboard.press(step.key === "Space" ? " " : step.key);
          entry.point = { ...mouse };
          await sleep(250);
          await settleLoad();
          if (samePage(before, page.url()) === false) {
            entry.navigated = true;
          }
          break;
        }
      }
      entry.end = Date.now();
      steps.push(entry);
      if (step.action !== "wait") {
        await sleep((step.pause ?? between(pace.after)) * 1000);
      }
    }
    await sleep(600);
    endWall = Date.now();
    cursor.push({ wall: endWall, x: mouse.x, y: mouse.y });
    keep = true;
  } finally {
    await context.close().catch(() => {});
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (!keep) {
      fs.rmSync(rawDir, { recursive: true, force: true });
    }
  }

  const raw = await video.path();
  return finishRecording({ dir, raw, walk, flashWall, startWall, endWall, cursor, clicks, steps });
};

const finishRecording = async ({ dir, raw, walk, flashWall, startWall, endWall, cursor, clicks, steps }) => {
  const flash = findFlash(raw);
  if (flash === null) {
    throw new Refusal("Refused: the recording could not be timed.", [
      `The sync flash at the start of ${raw} was not found. Run the walkthrough again; if this repeats, the video is kept there for a look.`,
    ]);
  }
  const output = path.join(dir, "recording.mp4");
  await runFfmpeg([
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    raw,
    "-vf",
    "setpts=PTS-STARTPTS,format=yuv420p",
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-movflags",
    "+faststart",
    output,
  ]);
  const info = probe(output);
  const at = (wall) => Math.round((flash + (wall - flashWall) / 1000) * 1000) / 1000;
  const round = (n) => Math.round(n * 10) / 10;
  const box = (b) => (b ? { x: round(b.x), y: round(b.y), width: round(b.width), height: round(b.height) } : null);
  const events = {
    version: 1,
    source: "web",
    video: "recording.mp4",
    width: info.width,
    height: info.height,
    duration: Math.round(info.duration * 1000) / 1000,
    start: Math.max(0, at(startWall)),
    end: Math.min(info.duration, at(endWall)),
    cursor: cursor.map((c) => ({ t: Math.max(0, at(c.wall)), x: round(c.x), y: round(c.y) })),
    clicks: clicks.map((c) => ({ t: at(c.wall), x: round(c.x), y: round(c.y) })),
    steps: steps.map((s) => ({
      index: s.index,
      action: s.action,
      start: at(s.start),
      t: at(s.t),
      end: at(s.end),
      ...(s.label ? { label: s.label } : {}),
      box: box(s.box),
      point: s.point ? { x: round(s.point.x), y: round(s.point.y) } : null,
      ...(s.zoom !== undefined ? { zoom: s.zoom } : {}),
      ...(s.navigated ? { navigated: true } : {}),
    })),
    blur: walk.blur.filter((b) => !("selector" in b)),
    capture: { runner: `playwright ${PLAYWRIGHT_VERSION}`, viewport: walk.viewport, flashSeconds: flash, sourceFps: info.fps },
    recordedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "events.json"), JSON.stringify(events, null, 2) + "\n");
  fs.rmSync(path.dirname(raw), { recursive: true, force: true });
  return { events, output };
};
