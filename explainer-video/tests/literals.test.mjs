// No colour, font or logo literals in components and scenes: they come from the brand.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { scanSource } from "./colour-literals.mjs";
import { FIXTURES, TEMPLATE, filesIn } from "./helpers.mjs";

const sources = (dir) => filesIn(dir).filter((f) => /\.(ts|tsx)$/.test(f));

const scanned = () => [...sources(path.join(TEMPLATE, "src")), ...sources(path.join(FIXTURES, "custom"))];

test("the scanner sees every component, scene and custom scene", () => {
  const names = scanned().map((f) => path.basename(f));
  for (const expected of [
    "TitleScene.tsx",
    "NumberScene.tsx",
    "BarsScene.tsx",
    "ChecklistScene.tsx",
    "BeforeAfterScene.tsx",
    "StatementScene.tsx",
    "ClosingScene.tsx",
    "CaptionLayer.tsx",
    "SegmentPlayer.tsx",
    "Chrome.tsx",
    "SafeZoneGuide.tsx",
    "SceneOverVideo.tsx",
    "RingScene.tsx",
    "ScreenDemo.tsx",
    "ScreenStage.tsx",
    "CursorLayer.tsx",
    "BlurLayer.tsx",
    "StepLabel.tsx",
    "Clip.tsx",
  ]) {
    assert.ok(names.includes(expected), `${expected} is scanned`);
  }
});

test("no hex colours, colour functions, colour names, font names or logo paths in components and scenes", () => {
  const problems = [];
  for (const file of scanned()) {
    for (const finding of scanSource(fs.readFileSync(file, "utf8"))) {
      problems.push(`${path.relative(TEMPLATE, file)}:${finding.line} ${finding.rule}: ${finding.text}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the scanner catches each kind of literal", () => {
  const planted = [
    ['const a = { color: "#F97316" };', "hex colour"],
    ["const a = { color: '#fff' };", "hex colour"],
    ['const a = { background: "rgba(0,0,0,0.4)" };', "colour function"],
    ["const a = { color: `hsl(20 90% 50%)` };", "colour function"],
    ['const a = { color: "white" };', "named colour"],
    ['const a = { border: "2px solid orange" };', "named colour"],
    ['const a = <svg fill="black" />;', "named colour"],
    ['const a = { fontFamily: "Inter, sans-serif" };', "literal font"],
    ['const a = <Img src={staticFile("logo.svg")} />;', "literal public file"],
  ];
  for (const [source, rule] of planted) {
    const findings = scanSource(source);
    assert.ok(
      findings.some((f) => f.rule === rule),
      `expected "${rule}" in: ${source}`,
    );
  }
});

test("the scanner leaves brand references and module names alone", () => {
  const clean = [
    'import { Logo } from "../components/Logo";',
    "const a = { color: palette.text, background: palette.accent };",
    "const a = { boxShadow: `0 10px 30px ${palette.shadow}` };",
    'const a = { fontFamily: theme.fontFamily, borderRadius: "16px 16px 0 0" };',
    'const a = <Img src={staticFile(brand.logo)} />;',
    'const a = { textShadow: onCard ? "none" : theme.faceShadow };',
  ];
  for (const source of clean) {
    assert.deepEqual(scanSource(source), [], source);
  }
});
