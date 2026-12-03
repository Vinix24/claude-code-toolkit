// Shared paths and helpers for the explainer-video tests (node:test, Node 18 or newer).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = path.resolve(PLUGIN, "..");
export const SKILL = path.join(PLUGIN, "skills", "explainer-video");
export const TEMPLATE = path.join(SKILL, "template");
export const SCRIPT = path.join(SKILL, "scripts", "explainer.mjs");
export const FIXTURES = path.join(PLUGIN, "tests", "fixtures");

/** A fresh empty folder in the system temp directory; removed by the caller. */
export const tempDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), `explainer-video-${prefix}-`));

/** Runs the skill's script with Node and returns status, stdout and stderr. */
export const runScript = (args, options = {}) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", ...options });

/** Runs a Node script inside a project. */
export const runNode = (cwd, args, options = {}) =>
  spawnSync(process.execPath, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...options });

export const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

export const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
};

/** Width and height of a PNG from its header. */
export const pngSize = (file) => {
  const bytes = fs.readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

/** Copies the fixture brands into a project's public/brands/ folder. */
export const installFixtureBrands = (project) => {
  for (const name of ["dark", "light"]) {
    const from = path.join(FIXTURES, "brands", name);
    const to = path.join(project, "public", "brands", name);
    fs.mkdirSync(to, { recursive: true });
    for (const file of fs.readdirSync(from)) {
      if (file.endsWith(".svg")) fs.copyFileSync(path.join(from, file), path.join(to, file));
    }
  }
};

export const brandFile = (name) => path.join(FIXTURES, "brands", name, "brand.json");
export const storyFile = (name) => path.join(FIXTURES, "stories", `${name}.json`);

/** Every file below a folder, recursively, as absolute paths. */
export const filesIn = (dir) => {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") out.push(...filesIn(full));
    } else {
      out.push(full);
    }
  }
  return out;
};

/** Like runScript, but without blocking the event loop (needed when the test serves HTTP). */
export const runScriptAsync = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
