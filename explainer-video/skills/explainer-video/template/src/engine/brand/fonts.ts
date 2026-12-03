// Loads the brand font: a Google Font by name, or font files in public/.
// Rendering waits until the font is ready, so no frame shows the fallback by accident.

import { useEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import { getAvailableFonts } from "@remotion/google-fonts";
import { loadFont as loadLocalFont } from "@remotion/fonts";
import type { Brand } from "../model/brand.mjs";

type BrandFont = Brand["font"];

const WANTED_WEIGHTS = ["400", "500", "600", "700", "800", "900"];

export const findGoogleFont = (family: string) =>
  getAvailableFonts().find((f) => f.fontFamily.toLowerCase() === family.trim().toLowerCase());

const loadGoogle = async (family: string): Promise<void> => {
  const entry = findGoogleFont(family);
  if (!entry) {
    throw new Error(`The Google Font "${family}" does not exist in @remotion/google-fonts. Check the spelling on fonts.google.com.`);
  }
  const font = await entry.load();
  const info = font.getInfo();
  const normal = info.fonts.normal ?? {};
  const weights = WANTED_WEIGHTS.filter((w) => w in normal);
  const subsets = ["latin", "latin-ext"].filter((s) => info.subsets.includes(s));
  const loaded = font.loadFont("normal", {
    weights: weights.length > 0 ? weights : undefined,
    subsets: subsets.length > 0 ? subsets : undefined,
    ignoreTooManyRequestsWarning: true,
  });
  await loaded.waitUntilDone();
};

const loadLocal = async (font: Extract<BrandFont, { source: "local" }>): Promise<void> => {
  await Promise.all(
    font.files.map((file) =>
      loadLocalFont({ family: font.family, url: staticFile(file.path), weight: file.weight, style: file.style }),
    ),
  );
};

const cache = new Map<string, Promise<void>>();

const loadBrandFont = (font: BrandFont): Promise<void> => {
  const key = JSON.stringify(font);
  let pending = cache.get(key);
  if (!pending) {
    pending = font.source === "google" ? loadGoogle(font.family) : loadLocal(font);
    cache.set(key, pending);
  }
  return pending;
};

const cssFamily = (family: string, fallback: string) => `"${family.replace(/"/g, "")}", ${fallback}`;

/** The family name the browser registers: Google's own spelling, or the name in brand.json. */
const registeredFamily = (font: BrandFont) =>
  font.source === "google" ? (findGoogleFont(font.family)?.fontFamily ?? font.family) : font.family;

/** The CSS font-family for the brand, with the system fallback behind it. */
export const useBrandFont = (font: BrandFont): string => {
  const [handle] = useState(() => delayRender(`Loading the brand font "${font.family}"`));
  const done = useRef(false);

  useEffect(() => {
    loadBrandFont(font)
      .then(() => {
        if (!done.current) {
          done.current = true;
          continueRender(handle);
        }
      })
      .catch((err: unknown) => cancelRender(err));
  }, [font, handle]);

  return cssFamily(registeredFamily(font), font.fallback);
};
