#!/usr/bin/env node
// The explainer-video skill's own tool. Node 18 or newer, standard library only, on macOS,
// Windows and Linux. Child processes start without a shell, except npm on Windows, which
// is a .cmd file and needs one (its arguments here are fixed words, never paths).
//
//   node explainer.mjs doctor [--recordings]
//   node explainer.mjs scaffold <project-dir> --accept-remotion-license [--no-install]
//   node explainer.mjs update <project-dir> [--yes] [--diff] [--no-install] [--json]
//   node explainer.mjs site <url>
//   node explainer.mjs logo --project <dir> (--file <path> | --url <url>) [--name logo]
//   node explainer.mjs handoff --video <file.mp4> --post <post.md> [--title "..."] [--replace]
//
// Exit codes: 0 done, 1 refused or failed, 2 usage error, 3 needs the user's consent.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = path.join(SKILL_DIR, "template");
const PLUGIN_JSON = path.resolve(SKILL_DIR, "..", "..", ".claude-plugin", "plugin.json");
const VERSION_FILE = ".explainer-video-version";
const ENGINE = path.join("src", "engine");
const MANIFEST = "manifest.json";

export const REMOTION_LICENSE =
  "Remotion is free for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation. " +
  "Larger companies need a Remotion Company License (https://remotion.pro). " +
  "Terms: https://github.com/remotion-dev/remotion/blob/main/LICENSE.md";

class UsageError extends Error {}
class Refusal extends Error {
  constructor(summary, problems = []) {
    super(summary);
    this.problems = problems;
  }
}
class NeedsConsent extends Error {}

const pluginVersion = () => JSON.parse(fs.readFileSync(PLUGIN_JSON, "utf8")).version;

const parseArgs = (argv, booleans) => {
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
      if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) {
        throw new UsageError(`--${key} needs a value`);
      }
      options[key] = argv[++i];
    }
  }
  return { positionals, options };
};

// ---------------------------------------------------------------- files

const walk = (dir, base = dir) => {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "__pycache__") continue;
      out.push(...walk(full, base));
    } else if (entry.isFile()) {
      out.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return out.sort();
};

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const copyTree = (from, to, skip = () => false) => {
  for (const rel of walk(from)) {
    if (skip(rel)) continue;
    const target = path.join(to, ...rel.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(from, ...rel.split("/")), target);
  }
};

const engineManifest = (engineDir) => {
  const files = {};
  for (const rel of walk(engineDir)) {
    if (rel !== MANIFEST) files[rel] = sha256(path.join(engineDir, ...rel.split("/")));
  }
  return files;
};

const writeEngineStamp = (project, version) => {
  const engineDir = path.join(project, ENGINE);
  fs.writeFileSync(
    path.join(engineDir, MANIFEST),
    JSON.stringify({ version, files: engineManifest(engineDir) }, null, 2) + "\n",
  );
  fs.writeFileSync(path.join(project, VERSION_FILE), `${version}\n`);
};

const npm = (args, cwd) => {
  const windows = process.platform === "win32";
  return spawnSync(windows ? "npm.cmd" : "npm", args, { cwd, stdio: "inherit", shell: windows });
};

const installProject = (project) => {
  const install = npm(["install", "--no-audit", "--no-fund"], project);
  if (install.error || install.status !== 0) {
    throw new Refusal("npm install failed.", [
      install.error ? String(install.error.message) : `npm exited with ${install.status}; see the output above.`,
    ]);
  }
  const browser = spawnSync(process.execPath, [path.join(project, ENGINE, "cli", "video.mjs"), "browser"], {
    cwd: project,
    stdio: "inherit",
  });
  if (browser.status !== 0) {
    throw new Refusal("Remotion could not download its headless Chrome.", ["See the output above; rerun `npm run render` later to retry."]);
  }
};

// ---------------------------------------------------------------- doctor

const programVersion = (program, args) => {
  const windows = process.platform === "win32";
  const shell = windows && program === "npm";
  const result = spawnSync(shell ? "npm.cmd" : program, args, { encoding: "utf8", shell });
  if (result.error || result.status !== 0) return null;
  return (result.stdout || result.stderr).split("\n")[0].trim();
};

const INSTALL_HINTS = {
  node: { darwin: "brew install node", win32: "winget install OpenJS.NodeJS.LTS", linux: "see https://nodejs.org (or your package manager)" },
  ffmpeg: { darwin: "brew install ffmpeg", win32: "winget install --id Gyan.FFmpeg -e", linux: "sudo apt install ffmpeg" },
};
const hint = (tool) => INSTALL_HINTS[tool][process.platform] ?? INSTALL_HINTS[tool].linux;

const doctor = ({ options }) => {
  const major = Number(process.versions.node.split(".")[0]);
  const report = {
    platform: `${process.platform}-${process.arch}`,
    node: { version: process.versions.node, ok: major >= 18, install: hint("node") },
    npm: { version: programVersion("npm", ["--version"]) },
  };
  if (options.recordings) {
    report.ffmpeg = { version: programVersion("ffmpeg", ["-hide_banner", "-version"]), install: hint("ffmpeg") };
    report.ffprobe = { version: programVersion("ffprobe", ["-hide_banner", "-version"]) };
  }
  report.ok = report.node.ok && Boolean(report.npm.version) && (!options.recordings || Boolean(report.ffmpeg.version && report.ffprobe.version));
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
};

// ---------------------------------------------------------------- scaffold

const scaffold = ({ positionals, options }) => {
  const target = positionals[0];
  if (!target) throw new UsageError("name the project folder, for example ./explainer-video");
  const project = path.resolve(target);
  if (!options["accept-remotion-license"]) {
    console.error(REMOTION_LICENSE);
    throw new NeedsConsent("Show the licence line above to the user. After they agree, run scaffold again with --accept-remotion-license.");
  }
  if (fs.existsSync(path.join(project, VERSION_FILE))) {
    throw new Refusal("Refused: this folder is already an explainer-video project.", [`Use \`update ${target}\` to update its engine.`]);
  }
  if (fs.existsSync(project) && fs.readdirSync(project).length > 0) {
    throw new Refusal("Refused: the folder is not empty.", [`${project} has files in it. Pick a new or empty folder.`]);
  }
  fs.mkdirSync(project, { recursive: true });
  copyTree(TEMPLATE, project, (rel) => rel === "_gitignore");
  fs.copyFileSync(path.join(TEMPLATE, "_gitignore"), path.join(project, ".gitignore"));
  for (const dir of ["stories", "recordings", "walkthroughs", "clips", path.join("public", "brand")]) {
    fs.mkdirSync(path.join(project, dir), { recursive: true });
  }
  const version = pluginVersion();
  writeEngineStamp(project, version);
  if (!options["no-install"]) {
    installProject(project);
  }
  console.log(
    JSON.stringify({ ok: true, project, version, installed: !options["no-install"], next: "write brand.json, then run npm run check" }, null, 2),
  );
};

// ---------------------------------------------------------------- update

const lineDiff = (a, b, label) => {
  const x = a.split("\n");
  const y = b.split("\n");
  const n = x.length;
  const m = y.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) {
      ops.push([" ", x[i]]);
      i++;
      j++;
    } else if (j < m && (i === n || lcs[i][j + 1] >= lcs[i + 1][j])) {
      ops.push(["+", y[j++]]);
    } else {
      ops.push(["-", x[i++]]);
    }
  }
  const out = [`--- installed/${label}`, `+++ new/${label}`];
  const context = 2;
  const changed = ops.map((op, k) => (op[0] !== " " ? k : -1)).filter((k) => k >= 0);
  let k = 0;
  while (k < changed.length) {
    let start = Math.max(0, changed[k] - context);
    let end = Math.min(ops.length, changed[k] + context + 1);
    while (k + 1 < changed.length && changed[k + 1] - context <= end) {
      k++;
      end = Math.min(ops.length, changed[k] + context + 1);
    }
    out.push(`@@ lines near ${start + 1} @@`);
    for (const [sign, line] of ops.slice(start, end)) out.push(`${sign}${line}`);
    k++;
  }
  return out.join("\n");
};

const PINNED_SECTIONS = ["dependencies", "devDependencies", "overrides"];

const updatePlan = (project) => {
  const projectEngine = path.join(project, ENGINE);
  const templateEngine = path.join(TEMPLATE, ENGINE);
  const installed = fs.existsSync(path.join(project, VERSION_FILE))
    ? fs.readFileSync(path.join(project, VERSION_FILE), "utf8").trim()
    : null;
  if (!installed) {
    throw new Refusal("Refused: this is not an explainer-video project.", [`${project} has no ${VERSION_FILE}.`]);
  }
  const manifestFile = path.join(projectEngine, MANIFEST);
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")).files : {};
  const current = engineManifest(projectEngine);
  const next = engineManifest(templateEngine);
  const added = Object.keys(next).filter((f) => !(f in current));
  const removed = Object.keys(current).filter((f) => !(f in next));
  const changed = Object.keys(next).filter((f) => f in current && current[f] !== next[f]);
  const localEdits = Object.keys(current).filter((f) => manifest[f] !== current[f]);

  const projectPkg = JSON.parse(fs.readFileSync(path.join(project, "package.json"), "utf8"));
  const templatePkg = JSON.parse(fs.readFileSync(path.join(TEMPLATE, "package.json"), "utf8"));
  const dependencies = [];
  for (const section of PINNED_SECTIONS) {
    for (const [name, version] of Object.entries(templatePkg[section] ?? {})) {
      const have = projectPkg[section]?.[name];
      if (have !== version) dependencies.push({ section, name, from: have ?? null, to: version });
    }
  }
  return { installed, available: pluginVersion(), added, changed, removed, localEdits, dependencies };
};

const update = ({ positionals, options }) => {
  if (!positionals[0]) throw new UsageError("name the project folder");
  const project = path.resolve(positionals[0]);
  const plan = updatePlan(project);
  const nothing = !plan.added.length && !plan.changed.length && !plan.removed.length && !plan.dependencies.length;
  if (options.json) {
    console.log(JSON.stringify({ ...plan, upToDate: nothing, applied: Boolean(options.yes) && !nothing }, null, 2));
  } else {
    console.log(`Installed engine: ${plan.installed}. Plugin version: ${plan.available}.`);
    if (nothing) {
      console.log("The engine is up to date. Nothing to change.");
    }
    for (const f of plan.added) console.log(`  add      src/engine/${f}`);
    for (const f of plan.changed) console.log(`  change   src/engine/${f}`);
    for (const f of plan.removed) console.log(`  remove   src/engine/${f}`);
    for (const d of plan.dependencies) console.log(`  package  ${d.name}: ${d.from ?? "(none)"} -> ${d.to} (${d.section})`);
    if (plan.localEdits.length) {
      console.log("Local edits inside src/engine/ that an update overwrites:");
      for (const f of plan.localEdits) console.log(`  edited   src/engine/${f}`);
    }
    console.log(
      "Untouched: brand.json, stories/, recordings/, walkthroughs/, clips/, .browser-profiles/, public/, src/Root.tsx, src/index.ts, src/scenes/custom/, src/examples/ and every other file outside src/engine/.",
    );
  }
  if (options.diff) {
    for (const f of plan.changed) {
      const parts = f.split("/");
      console.log(
        lineDiff(
          fs.readFileSync(path.join(project, ENGINE, ...parts), "utf8"),
          fs.readFileSync(path.join(TEMPLATE, ENGINE, ...parts), "utf8"),
          `src/engine/${f}`,
        ),
      );
    }
  }
  if (nothing) return;
  if (!options.yes) {
    if (!options.json) console.log("Nothing changed. Run again with --yes to apply.");
    return;
  }
  const engineDir = path.join(project, ENGINE);
  fs.rmSync(engineDir, { recursive: true, force: true });
  copyTree(path.join(TEMPLATE, ENGINE), engineDir);
  if (plan.dependencies.length) {
    const pkgFile = path.join(project, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    for (const d of plan.dependencies) {
      pkg[d.section] = { ...(pkg[d.section] ?? {}), [d.name]: d.to };
    }
    fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
  }
  writeEngineStamp(project, plan.available);
  if (plan.dependencies.length && !options["no-install"]) {
    installProject(project);
  }
  if (!options.json) console.log(`Updated src/engine/ to ${plan.available}.`);
};

// ---------------------------------------------------------------- site

const fetchText = async (url, limit) => {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    headers: { "user-agent": "explainer-video/1.0 (+https://github.com/Vinix24/claude-code-toolkit)" },
  });
  if (!response.ok) throw new Refusal(`Fetching ${url} failed.`, [`HTTP ${response.status}`]);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > limit) throw new Refusal(`${url} is larger than ${Math.round(limit / 1e6)} MB.`);
  return { text: buffer.toString("utf8"), url: response.url, type: response.headers.get("content-type") ?? "" };
};

const attrs = (tag) => {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return out;
};

const toHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();

export const cssColors = (css) => {
  const found = [];
  for (const m of css.matchAll(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g)) {
    let h = m[1];
    if (h.length <= 4) h = h.slice(0, 3).split("").map((c) => c + c).join("");
    found.push("#" + h.slice(0, 6).toUpperCase());
  }
  for (const m of css.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/g)) {
    found.push(toHex(Number(m[1]), Number(m[2]), Number(m[3])));
  }
  return found;
};

const isGrey = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) < 18;
};

/** Font services whose CSS holds no brand colours; their family names are read from the link. */
const FONT_CSS_HOSTS = /fonts\.googleapis\.com|use\.typekit\.net|fonts\.bunny\.net/;

export const analyseSite = (html, css, baseUrl) => {
  const resolve = (href) => {
    try {
      return new URL(href, baseUrl).href;
    } catch {
      return null;
    }
  };
  const themeColors = [];
  const logoCandidates = [];
  const stylesheets = [];
  const googleFonts = new Set();
  for (const m of html.matchAll(/<(meta|link|img)\b[^>]*>/gi)) {
    const tag = m[1].toLowerCase();
    const a = attrs(m[0]);
    if (tag === "meta") {
      const name = (a.name ?? a.property ?? "").toLowerCase();
      if (["theme-color", "msapplication-tilecolor", "msapplication-navbutton-color"].includes(name) && a.content) {
        themeColors.push(...cssColors(a.content));
      }
      if (name === "og:image" && a.content) logoCandidates.push({ url: resolve(a.content), source: "og:image" });
    } else if (tag === "link") {
      const rel = (a.rel ?? "").toLowerCase();
      if (rel.includes("stylesheet") && a.href && !FONT_CSS_HOSTS.test(a.href)) stylesheets.push(resolve(a.href));
      if (rel.includes("icon") && a.href) {
        logoCandidates.push({ url: resolve(a.href), source: rel });
        if (a.color) themeColors.push(...cssColors(a.color));
      }
      if (a.href && /fonts\.googleapis\.com/.test(a.href)) {
        for (const f of a.href.matchAll(/family=([^&:;]+)/g)) googleFonts.add(decodeURIComponent(f[1]).replace(/\+/g, " "));
      }
    } else if (tag === "img") {
      const hintText = `${a.src ?? ""} ${a.alt ?? ""} ${a.class ?? ""} ${a.id ?? ""}`.toLowerCase();
      if (hintText.includes("logo") && a.src) logoCandidates.push({ url: resolve(a.src), source: "img" });
    }
  }
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const styleAttrs = [...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join("\n");
  const allCss = [inline, styleAttrs, css].join("\n");

  const counts = new Map();
  for (const hex of cssColors(allCss)) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  const colors = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([hex, count]) => ({ hex, count, grey: isGrey(hex) }));

  const variables = [];
  for (const m of allCss.matchAll(/(--[a-zA-Z0-9-_]+)\s*:\s*([^;}\n]+)/g)) {
    const value = cssColors(m[2])[0];
    if (value && /(color|colour|primary|secondary|accent|brand|background|bg|text|fg)/i.test(m[1])) {
      variables.push({ name: m[1], hex: value });
    }
  }
  const fontCounts = new Map();
  for (const m of allCss.matchAll(/font-family\s*:\s*([^;}\n]+)/gi)) {
    const first = m[1].split(",")[0].trim().replace(/^["']|["']$/g, "");
    if (first && !first.startsWith("var(") && !/^(inherit|initial|unset|sans-serif|serif|monospace|system-ui)$/i.test(first)) {
      fontCounts.set(first, (fontCounts.get(first) ?? 0) + 1);
    }
  }
  const fonts = [...fontCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([family, count]) => ({ family, count }));
  const seen = new Set();
  return {
    themeColors: [...new Set(themeColors)],
    cssVariables: variables.filter((v) => !seen.has(v.name) && seen.add(v.name)).slice(0, 24),
    colors,
    fonts,
    googleFonts: [...googleFonts],
    logoCandidates: logoCandidates.filter((c, i, all) => c.url && all.findIndex((d) => d.url === c.url) === i),
    stylesheets: stylesheets.filter(Boolean),
  };
};

const site = async ({ positionals }) => {
  const url = positionals[0];
  if (!url || !/^https?:\/\//i.test(url)) throw new UsageError("give the website as a full URL, such as https://example.com");
  const page = await fetchText(url, 3e6);
  const first = analyseSite(page.text, "", page.url);
  const sheets = [];
  for (const sheet of first.stylesheets.slice(0, 6)) {
    try {
      sheets.push((await fetchText(sheet, 3e6)).text);
    } catch {
      // A stylesheet that cannot be read is skipped; the report lists what was read.
    }
  }
  const result = analyseSite(page.text, sheets.join("\n"), page.url);
  console.log(JSON.stringify({ url: page.url, stylesheetsRead: sheets.length, ...result }, null, 2));
};

// ---------------------------------------------------------------- logo

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const imageKindOf = (bytes) => {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_MAGIC)) return "png";
  const head = bytes.subarray(0, 4096).toString("utf8").replace(/^﻿/, "").trimStart();
  if ((head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!--")) && head.includes("<svg")) return "svg";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0) return "ico";
  return null;
};

const logo = async ({ options }) => {
  if (!options.project) throw new UsageError("--project names the project folder");
  if (Boolean(options.file) === Boolean(options.url)) throw new UsageError("give exactly one of --file or --url");
  const name = options.name ?? "logo";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$/.test(name)) throw new UsageError("--name is a plain file name without extension, such as logo or logo-light");
  let bytes;
  let from;
  if (options.file) {
    const file = path.resolve(options.file);
    if (!fs.existsSync(file)) throw new Refusal("Refused: the logo file does not exist.", [file]);
    bytes = fs.readFileSync(file);
    from = file;
  } else {
    if (!/^https?:\/\//i.test(options.url)) throw new UsageError("--url must start with http:// or https://");
    const response = await fetch(options.url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Refusal("Refused: the logo could not be downloaded.", [`${options.url}: HTTP ${response.status}`]);
    bytes = Buffer.from(await response.arrayBuffer());
    from = response.url;
  }
  if (bytes.length > 5e6) throw new Refusal("Refused: the logo is larger than 5 MB.", [from]);
  const kind = imageKindOf(bytes);
  if (kind !== "svg" && kind !== "png") {
    throw new Refusal("Refused: the logo must be an SVG or PNG file.", [
      `${from} is ${kind ? kind.toUpperCase() : "not an image this tool recognises"}. Export the logo as SVG or PNG (with transparency) and try again.`,
    ]);
  }
  const relative = `brand/${name}.${kind}`;
  const target = path.join(path.resolve(options.project), "public", "brand", `${name}.${kind}`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  console.log(JSON.stringify({ ok: true, logo: relative, kind, bytes: bytes.length, from }, null, 2));
};

// ---------------------------------------------------------------- handoff

const yamlString = (value) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * Sets top-level keys in the frontmatter of a Markdown post and leaves everything else,
 * including the post text, byte for byte as it was.
 */
export const setFrontmatter = (source, entries) => {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const match = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(source);
  const lines = match ? match[1].split(/\r?\n/) : [];
  for (const [key, value] of entries) {
    const line = `${key}: ${value}`;
    const at = lines.findIndex((l) => new RegExp(`^${key}\\s*:`).test(l));
    if (at === -1) {
      lines.push(line);
    } else {
      let end = at + 1;
      const indented = (/** @type {string} */ l) => /^\s+\S/.test(l);
      while (end < lines.length) {
        if (indented(lines[end])) {
          end++;
          continue;
        }
        const nextFilled = lines.slice(end).find((l) => l.trim() !== "");
        if (lines[end].trim() === "" && nextFilled !== undefined && indented(nextFilled)) {
          end++;
          continue;
        }
        break;
      }
      lines.splice(at, end - at, line);
    }
  }
  const head = `---${newline}${lines.join(newline)}${newline}---${newline}`;
  return match ? head + source.slice(match[0].length) : head + source;
};

const handoff = ({ options }) => {
  if (!options.video || !options.post) throw new UsageError("--video and --post are both needed");
  const video = path.resolve(options.video);
  const post = path.resolve(options.post);
  if (!fs.existsSync(video)) throw new Refusal("Refused: the video does not exist.", [video]);
  if (!fs.existsSync(post) || !post.toLowerCase().endsWith(".md")) throw new Refusal("Refused: the post must be an existing .md file.", [post]);
  const size = fs.statSync(video).size;
  if (size < 75_000 || size > 500_000_000) {
    throw new Refusal("Refused: LinkedIn accepts videos from 75 KB to 500 MB.", [`${video} is ${(size / 1e6).toFixed(2)} MB.`]);
  }
  const target = post.replace(/\.md$/i, ".mp4");
  if (fs.existsSync(target) && !options.replace) {
    throw new Refusal("Refused: a video with that name is already next to the post.", [`${target} exists. Pass --replace to overwrite it.`]);
  }
  fs.copyFileSync(video, target);
  const entries = [["format", "video"]];
  if (options.title) entries.push(["video_title", yamlString(options.title)]);
  const before = fs.readFileSync(post, "utf8");
  fs.writeFileSync(post, setFrontmatter(before, entries));
  console.log(JSON.stringify({ ok: true, video: target, post, frontmatter: Object.fromEntries(entries) }, null, 2));
};

// ---------------------------------------------------------------- main

const COMMANDS = {
  doctor: [doctor, ["recordings"]],
  scaffold: [scaffold, ["accept-remotion-license", "no-install"]],
  update: [update, ["yes", "diff", "no-install", "json"]],
  site: [site, []],
  logo: [logo, []],
  handoff: [handoff, ["replace"]],
};

const main = async () => {
  try {
    const [command, ...rest] = process.argv.slice(2);
    if (!command || !(command in COMMANDS)) {
      throw new UsageError(`commands: ${Object.keys(COMMANDS).join(", ")}`);
    }
    const [run, booleans] = COMMANDS[command];
    await run(parseArgs(rest, booleans));
  } catch (err) {
    if (err instanceof NeedsConsent) {
      console.error(err.message);
      process.exitCode = 3;
    } else if (err instanceof UsageError) {
      console.error(`Usage error: ${err.message}`);
      process.exitCode = 2;
    } else if (err instanceof Refusal) {
      console.error(err.message);
      for (const p of err.problems) console.error(`  - ${p}`);
      process.exitCode = 1;
    } else {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    }
  }
};

const invokedDirectly = () => {
  try {
    return Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

if (invokedDirectly()) {
  await main();
}
