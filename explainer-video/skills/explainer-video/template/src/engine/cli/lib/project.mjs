// Helpers shared by the engine's command-line tools: arguments, files, brand checks that
// need the file system, and the Remotion Node API. Cross-platform: paths go through
// node:path, child processes are started without a shell.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** The project folder: four levels above src/engine/cli/lib. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

/** Imports a module from src/engine by its path parts, on every platform. */
export const importEngine = (...parts) => import(pathToFileURL(path.join(ROOT, "src", "engine", ...parts)).href);

export class UsageError extends Error {}

/** A refusal raised in Node: a summary plus the problems, printed as a list. */
export class Refusal extends Error {
  /**
   * @param {string} summary
   * @param {string[]} problems
   */
  constructor(summary, problems) {
    super(summary);
    this.problems = problems;
  }
}

/**
 * Minimal argument parser: positionals plus --flag and --key value.
 * @param {string[]} argv
 * @param {string[]} booleans flags without a value
 */
export const parseArgs = (argv, booleans = []) => {
  const positionals = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const key = arg.slice(2, eq === -1 ? undefined : eq);
    if (eq !== -1) {
      options[key] = arg.slice(eq + 1);
    } else if (booleans.includes(key)) {
      options[key] = true;
    } else {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`--${key} needs a value`);
      }
      options[key] = value;
      i++;
    }
  }
  return { positionals, options };
};

/** Turns a RefusedError from the engine's model into a Refusal for printing. */
export const asRefusal = (err) =>
  err && err.name === "RefusedError" && Array.isArray(err.problems) ? new Refusal(err.summary, err.problems) : err;

/** Reads and parses a JSON file, or explains what is wrong with it. Undefined when absent. */
export const readJson = (file, label = path.basename(file)) => {
  if (!fs.existsSync(file)) {
    return undefined;
  }
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    throw new Refusal(`Refused: ${label} is not valid JSON.`, [`${label}: ${err.message}`]);
  }
};

/** What kind of image a file is, judged by its bytes rather than its name. */
export const imageKind = (file) => {
  const bytes = fs.readFileSync(file);
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  const head = bytes.subarray(0, 4096).toString("utf8").replace(/^﻿/, "").trimStart();
  if ((head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!--")) && head.includes("<svg")) {
    return "svg";
  }
  return null;
};

/** The path of a file in public/, from the forward-slash path that brand.json holds. */
export const publicFile = (publicDir, relative) => path.join(publicDir, ...relative.split("/"));

/** A label for a file in messages: relative to the current folder when that is shorter. */
export const labelOf = (file) => {
  const relative = path.relative(process.cwd(), file);
  return relative && !relative.startsWith("..") ? relative : file;
};

/**
 * Checks of brand.json that need the file system: the logo and font files exist and are
 * what their names say, and a Google Font name exists. Returns problems; empty means fine.
 */
export const brandFileProblems = async (brand, publicDir = path.join(ROOT, "public")) => {
  const problems = [];
  const logos = [["logo", brand.logo]];
  if (brand.variants?.light?.logo) {
    logos.push(["variants.light.logo", brand.variants.light.logo]);
  }
  for (const [field, logo] of logos) {
    const file = publicFile(publicDir, logo);
    if (!fs.existsSync(file)) {
      problems.push(`brand.json > ${field}: public/${logo} does not exist. Put the SVG or PNG there or correct the path.`);
      continue;
    }
    const expected = logo.toLowerCase().endsWith(".png") ? "png" : "svg";
    if (imageKind(file) !== expected) {
      problems.push(`brand.json > ${field}: public/${logo} is not a valid ${expected.toUpperCase()} file.`);
    }
  }
  if (brand.font.source === "local") {
    for (const file of brand.font.files) {
      if (!fs.existsSync(publicFile(publicDir, file.path))) {
        problems.push(`brand.json > font.files: public/${file.path} does not exist.`);
      }
    }
  } else {
    const { getAvailableFonts } = await import("@remotion/google-fonts");
    const wanted = brand.font.family.trim().toLowerCase();
    if (!getAvailableFonts().some((f) => f.fontFamily.toLowerCase() === wanted)) {
      problems.push(
        `brand.json > font.family: "${brand.font.family}" is not a Google Font known to @remotion/google-fonts. Check the spelling on fonts.google.com.`,
      );
    }
  }
  return problems;
};

/** Loads and validates brand.json, including its files. Throws a Refusal. */
export const loadBrand = async (brandFile, publicDir) => {
  const { parseBrand } = await importEngine("model", "validate.mjs");
  const label = labelOf(brandFile);
  let brand;
  try {
    brand = parseBrand(readJson(brandFile, label), label);
  } catch (err) {
    throw asRefusal(err);
  }
  const problems = await brandFileProblems(brand, publicDir);
  if (problems.length > 0) {
    throw new Refusal("Refused: a file named in brand.json is missing or wrong.", problems);
  }
  return brand;
};

/** Prints a refusal or usage error and sets the exit code. */
export const reportFailure = (err) => {
  const failure = asRefusal(err);
  if (failure instanceof Refusal) {
    console.error(failure.message);
    for (const problem of failure.problems) {
      console.error(`  - ${problem}`);
    }
    process.exitCode = 1;
  } else if (failure instanceof UsageError) {
    console.error(`Usage error: ${failure.message}`);
    process.exitCode = 2;
  } else {
    console.error(failure instanceof Error ? failure.message : String(failure));
    process.exitCode = 1;
  }
};

const bundles = new Set();
let cleaningUp = false;

/** Removes the bundles this process made. A bundle is a copy of src/ and public/, often tens of megabytes. */
const removeBundles = () => {
  for (const dir of bundles) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  bundles.clear();
};

/**
 * Remembers a bundle so it is removed when this process ends, also on Ctrl+C. Only folders
 * that Remotion made in the system's temporary folder are removed, never one you named yourself.
 */
const removeOnExit = (dir) => {
  const inTemp = path.dirname(path.resolve(dir)) === fs.realpathSync(os.tmpdir()) || path.dirname(path.resolve(dir)) === path.resolve(os.tmpdir());
  if (!inTemp || !path.basename(dir).startsWith("remotion-webpack-bundle-")) {
    return;
  }
  bundles.add(dir);
  if (cleaningUp) {
    return;
  }
  cleaningUp = true;
  process.on("exit", removeBundles);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      removeBundles();
      process.exit(signal === "SIGINT" ? 130 : 143);
    });
  }
};

/**
 * Bundles src/ once; the result serves every still and video of this run. The entry point
 * is src/index.ts (your Root), or another one such as the screen demo entry of the engine.
 * The bundle lands in the system's temporary folder and is removed when the command ends.
 */
export const bundleProject = async ({ publicDir = path.join(ROOT, "public"), quiet = false, entryPoint = path.join(ROOT, "src", "index.ts") } = {}) => {
  const { bundle } = await import("@remotion/bundler");
  let last = -1;
  const dir = await bundle({
    entryPoint,
    publicDir,
    onProgress: (progress) => {
      const step = Math.floor(progress / 25);
      if (!quiet && step !== last) {
        last = step;
        process.stderr.write(`bundling ${progress}%\n`);
      }
    },
  });
  removeOnExit(dir);
  return dir;
};

/**
 * Selects a composition with its input props. calculateMetadata runs here, so an invalid
 * brand or storyboard is refused here with the reason.
 */
export const selectWithProps = async ({ serveUrl, id, inputProps, browser }) => {
  const { selectComposition } = await import("@remotion/renderer");
  try {
    return await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, logLevel: "error" });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const at = message.indexOf("Refused");
    if (at !== -1) {
      const lines = message.slice(at).split("\n");
      const problems = lines
        .slice(1)
        .filter((l) => l.trim().startsWith("- "))
        .map((l) => l.trim().slice(2));
      throw new Refusal(lines[0], problems);
    }
    throw err;
  }
};

export const renderVideo = async ({ serveUrl, composition, inputProps, browser, outputLocation, label }) => {
  const { renderMedia } = await import("@remotion/renderer");
  const { RENDER_PRESET } = await importEngine("model", "presets.mjs");
  let lastStep = -1;
  fs.mkdirSync(path.dirname(outputLocation), { recursive: true });
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    puppeteerInstance: browser,
    outputLocation,
    overwrite: true,
    logLevel: "error",
    ...RENDER_PRESET,
    onProgress: ({ progress }) => {
      const step = Math.floor(progress * 10);
      if (step !== lastStep) {
        lastStep = step;
        process.stderr.write(`${label}: ${Math.round(progress * 100)}%\n`);
      }
    },
  });
  return outputLocation;
};

export const renderFrame = async ({ serveUrl, composition, inputProps, browser, frame, output }) => {
  const { renderStill } = await import("@remotion/renderer");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  await renderStill({
    serveUrl,
    composition,
    inputProps,
    puppeteerInstance: browser,
    frame,
    output,
    imageFormat: "png",
    overwrite: true,
    logLevel: "error",
  });
  return output;
};

export const openRenderBrowser = async () => {
  const { openBrowser } = await import("@remotion/renderer");
  return openBrowser("chrome", { logLevel: "error" });
};

/** File size in megabytes with one decimal. */
export const megabytes = (file) => (fs.statSync(file).size / 1e6).toFixed(1);
