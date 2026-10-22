#!/usr/bin/env node
// Explainer videos from a storyboard: check, stills, render, studio.
//
//   node src/engine/cli/video.mjs check  [stories/<name>.json] [--brand brand.json] [--json]
//   node src/engine/cli/video.mjs stills stories/<name>.json [--format 4x5|9x16|both] [--out dir] [--guides]
//   node src/engine/cli/video.mjs render stories/<name>.json [--format 4x5|9x16|both] [--out file.mp4]
//   node src/engine/cli/video.mjs studio stories/<name>.json
//   node src/engine/cli/video.mjs browser
//
// Exit codes: 0 done, 1 refused or failed, 2 usage error.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  ROOT,
  Refusal,
  UsageError,
  asRefusal,
  bundleProject,
  importEngine,
  labelOf,
  loadBrand,
  megabytes,
  openRenderBrowser,
  parseArgs,
  readJson,
  renderFrame,
  renderVideo,
  reportFailure,
  selectWithProps,
} from "./lib/project.mjs";

const { FORMATS } = await importEngine("model", "formats.mjs");
const { buildTimeline, settledFrame } = await importEngine("model", "timeline.mjs");
const { parseStoryboard, assertVariants } = await importEngine("model", "validate.mjs");
const { resolvePalettes, contrastWarnings } = await importEngine("model", "palette.mjs");

const USAGE = `Usage:
  node src/engine/cli/video.mjs check  [stories/<name>.json] [--brand brand.json] [--json]
  node src/engine/cli/video.mjs stills stories/<name>.json [--format 4x5|9x16|both] [--brand brand.json] [--out dir] [--guides]
  node src/engine/cli/video.mjs render stories/<name>.json [--format 4x5|9x16|both] [--brand brand.json] [--out file.mp4]
  node src/engine/cli/video.mjs studio stories/<name>.json [--brand brand.json]
  node src/engine/cli/video.mjs browser`;

const formatsFrom = (value = "4x5") => {
  if (value === "both") {
    return Object.keys(FORMATS);
  }
  if (!(value in FORMATS)) {
    throw new UsageError(`--format is 4x5, 9x16 or both, not "${value}"`);
  }
  return [value];
};

const storyName = (file) => path.basename(file).replace(/\.json$/i, "");

const loadStoryboard = (file) => {
  const label = labelOf(file);
  if (!fs.existsSync(file)) {
    throw new Refusal("Refused: there is no storyboard.", [`${label} does not exist.`]);
  }
  try {
    return parseStoryboard(readJson(file, label), label);
  } catch (err) {
    throw asRefusal(err);
  }
};

/** Custom scenes must exist as a file and be registered before the bundle can use them. */
const customSceneProblems = (storyboard) => {
  const problems = [];
  const registryFile = path.join(ROOT, "src", "scenes", "custom", "index.ts");
  const registry = fs.existsSync(registryFile) ? fs.readFileSync(registryFile, "utf8").replace(/\/\/.*$/gm, "") : "";
  storyboard.scenes.forEach((scene, i) => {
    if (scene.type !== "custom") {
      return;
    }
    const file = path.join(ROOT, "src", "scenes", "custom", `${scene.component}.tsx`);
    if (!fs.existsSync(file)) {
      problems.push(`scenes[${i}].component: src/scenes/custom/${scene.component}.tsx does not exist.`);
    } else if (!new RegExp(`\\b${scene.component}\\b`).test(registry)) {
      problems.push(`scenes[${i}].component: ${scene.component} is not registered in src/scenes/custom/index.ts.`);
    }
  });
  return problems;
};

const prepare = async (options, storyFile) => {
  const brandFile = path.resolve(options.brand ?? path.join(ROOT, "brand.json"));
  const brand = await loadBrand(brandFile);
  const storyboard = storyFile ? loadStoryboard(path.resolve(storyFile)) : null;
  if (storyboard) {
    try {
      assertVariants(brand, storyboard, labelOf(path.resolve(storyFile)));
    } catch (err) {
      throw asRefusal(err);
    }
    const problems = customSceneProblems(storyboard);
    if (problems.length > 0) {
      throw new Refusal("Refused: the storyboard uses a custom scene that is not ready.", problems);
    }
  }
  return { brand, storyboard };
};

const describe = (brand, storyboard) => {
  const palettes = resolvePalettes(brand);
  const lines = [];
  const warnings = [];
  lines.push(`Brand: ${brand.name}`);
  lines.push(`  logo        public/${brand.logo}`);
  lines.push(`  font        ${brand.font.family} (${brand.font.source === "google" ? "Google Font" : "local file"}), fallback ${brand.font.fallback}`);
  for (const [variant, p] of Object.entries(palettes)) {
    const mark = (name) => (p.derived.includes(name) ? " (derived)" : "");
    lines.push(`  ${variant === "default" ? "colours" : `${variant} variant`}:`);
    lines.push(`    background  ${p.background}`);
    lines.push(`    surface     ${p.surface}${mark("surface")}`);
    lines.push(`    accent      ${p.accent}`);
    lines.push(`    text        ${p.text}${mark("text")}`);
    lines.push(`    muted       ${p.muted}${mark("muted")}`);
    lines.push(`    onAccent    ${p.onAccent}${mark("onAccent")}`);
    warnings.push(...contrastWarnings(p, variant));
  }
  for (const warning of warnings) {
    lines.push(`  warning: ${warning}`);
  }
  if (storyboard) {
    const fps = storyboard.fps;
    const timeline = buildTimeline(storyboard.scenes, fps);
    const total = timeline.reduce((sum, item) => sum + item.durationInFrames, 0);
    lines.push(`Storyboard: ${storyboard.title} (${(total / fps).toFixed(1)} s at ${fps} fps, ${timeline.length} scenes, lang ${storyboard.lang})`);
    for (const item of timeline) {
      const start = (item.from / fps).toFixed(1).padStart(5);
      const length = (item.durationInFrames / fps).toFixed(1).padStart(4);
      const variant = item.scene.variant === "light" ? " (light)" : "";
      lines.push(`  ${String(item.index + 1).padStart(2)}. ${start}s +${length}s  ${item.scene.type}${variant}`);
    }
  }
  return { lines, palettes, warnings };
};

const check = async ({ positionals, options }) => {
  const storyFile = positionals[0];
  const { brand, storyboard } = await prepare(options, storyFile);
  const { lines, palettes, warnings } = describe(brand, storyboard);
  if (options.json) {
    const timeline = storyboard ? buildTimeline(storyboard.scenes, storyboard.fps) : [];
    console.log(
      JSON.stringify(
        {
          ok: true,
          brand,
          palettes,
          warnings,
          storyboard: storyboard
            ? {
                title: storyboard.title,
                fps: storyboard.fps,
                seconds: timeline.reduce((sum, item) => sum + item.durationInFrames, 0) / storyboard.fps,
                scenes: timeline.map((item) => ({ type: item.scene.type, from: item.from, frames: item.durationInFrames })),
              }
            : null,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(lines.join("\n"));
    console.log(storyboard ? "OK: ready to render." : "OK: the brand is complete.");
  }
};

const withBundle = async (options, storyFile, work) => {
  if (!storyFile) {
    throw new UsageError("name the storyboard, for example stories/my-video.json");
  }
  const { brand, storyboard } = await prepare(options, storyFile);
  for (const warning of describe(brand, storyboard).warnings) {
    console.error(`warning: ${warning}`);
  }
  const serveUrl = await bundleProject();
  const browser = await openRenderBrowser();
  try {
    return await work({
      serveUrl,
      browser,
      inputProps: { brand, storyboard, safeZoneGuide: Boolean(options.guides) },
      storyboard,
    });
  } finally {
    await browser.close({ silent: true });
  }
};

const stills = async ({ positionals, options }) => {
  const storyFile = positionals[0];
  const formats = formatsFrom(options.format);
  await withBundle(options, storyFile, async ({ serveUrl, browser, inputProps, storyboard }) => {
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `explainer-${format}`, inputProps, browser });
      const dir = options.out
        ? path.resolve(options.out, formats.length > 1 ? format : "")
        : path.join(ROOT, "out", `${storyName(storyFile)}-${format}-stills`);
      for (const item of buildTimeline(storyboard.scenes, storyboard.fps)) {
        const file = path.join(dir, `${String(item.index + 1).padStart(2, "0")}-${item.scene.type}.png`);
        await renderFrame({ serveUrl, composition, inputProps, browser, frame: settledFrame(item, storyboard.fps), output: file });
        console.log(file);
      }
    }
  });
};

const render = async ({ positionals, options }) => {
  const storyFile = positionals[0];
  const formats = formatsFrom(options.format);
  if (options.out && formats.length > 1) {
    throw new UsageError("--out names one file; render one format at a time when you use it");
  }
  await withBundle(options, storyFile, async ({ serveUrl, browser, inputProps }) => {
    for (const format of formats) {
      const composition = await selectWithProps({ serveUrl, id: `explainer-${format}`, inputProps, browser });
      const output = options.out ? path.resolve(options.out) : path.join(ROOT, "out", `${storyName(storyFile)}-${format}.mp4`);
      await renderVideo({ serveUrl, composition, inputProps, browser, outputLocation: output, label: format });
      const seconds = (composition.durationInFrames / composition.fps).toFixed(1);
      console.log(`${output}  (${composition.width}x${composition.height}, ${composition.fps} fps, ${seconds} s, ${megabytes(output)} MB)`);
    }
  });
};

const studio = async ({ positionals, options }) => {
  const storyFile = positionals[0];
  if (!storyFile) {
    throw new UsageError("name the storyboard, for example stories/my-video.json");
  }
  const { brand, storyboard } = await prepare(options, storyFile);
  const propsFile = path.join(ROOT, "out", ".props", `${storyName(storyFile)}.json`);
  fs.mkdirSync(path.dirname(propsFile), { recursive: true });
  fs.writeFileSync(propsFile, JSON.stringify({ brand, storyboard }, null, 2));
  const cli = path.join(ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js");
  const child = spawn(process.execPath, [cli, "studio", path.join("src", "index.ts"), `--props=${propsFile}`], {
    cwd: ROOT,
    stdio: "inherit",
  });
  await new Promise((resolve) => child.on("exit", resolve));
};

const browser = async () => {
  const { ensureBrowser } = await import("@remotion/renderer");
  await ensureBrowser({ logLevel: "error" });
  console.log("Chrome Headless Shell for Remotion is installed.");
};

const COMMANDS = { check, stills, render, studio, browser };

try {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || !(command in COMMANDS)) {
    throw new UsageError(command ? `unknown command "${command}"\n${USAGE}` : USAGE);
  }
  await COMMANDS[command](parseArgs(rest, ["json", "guides"]));
} catch (err) {
  reportFailure(err);
}
