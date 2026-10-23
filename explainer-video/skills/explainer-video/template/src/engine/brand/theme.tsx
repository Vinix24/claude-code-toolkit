// The brand as React context. Every component and scene reads colours, font and logo
// through useTheme(); none of them holds a colour or a font of its own.

import React, { createContext, useContext, useMemo } from "react";
import { AbsoluteFill, staticFile, useVideoConfig } from "remotion";
import type { Brand } from "../model/brand.mjs";
import { faceShadow, resolvePalettes, type Palette, type VariantName } from "../model/palette.mjs";
import { formatOf, safeZoneOf, type FormatName } from "../model/formats.mjs";
import { useBrandFont } from "./fonts";

export type Theme = {
  /** The palette of the current variant. */
  palette: Palette;
  variant: VariantName;
  palettes: { default: Palette; light?: Palette };
  fontFamily: string;
  /** Logo for the current variant, ready for <Img src>. */
  logoSrc: string;
  brandName: string;
  lang: string;
  /** CSS text-shadow for caption words on video. */
  faceShadow: string;
  /** Whether scenes keep the caption band free; undefined means the format's default. */
  captionBand: boolean | undefined;
  brand: Brand;
};

const ThemeContext = createContext<Theme | null>(null);

export const useTheme = (): Theme => {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error("useTheme() is used outside <BrandProvider>. Wrap the composition in <BrandProvider brand={...}>.");
  }
  return theme;
};

const logoFor = (brand: Brand, variant: VariantName) =>
  staticFile(variant === "light" ? (brand.variants?.light?.logo ?? brand.logo) : brand.logo);

/**
 * Provides brand, font and layout options to everything inside. Transparent: it paints no
 * background, so it can sit over a video. Put <Backdrop /> inside for a brand background.
 */
export const BrandProvider: React.FC<{
  brand: Brand;
  lang?: string;
  /** Keep the caption band free in scenes. Default: on in 9:16, off in 4:5. */
  captionBand?: boolean;
  children: React.ReactNode;
}> = ({ brand, lang = "en", captionBand, children }) => {
  const fontFamily = useBrandFont(brand.font);
  const theme = useMemo<Theme>(() => {
    const palettes = resolvePalettes(brand);
    return {
      palette: palettes.default,
      variant: "default",
      palettes,
      fontFamily,
      logoSrc: logoFor(brand, "default"),
      brandName: brand.name,
      lang,
      faceShadow: faceShadow(brand),
      captionBand,
      brand,
    };
  }, [brand, fontFamily, lang, captionBand]);
  return (
    <ThemeContext.Provider value={theme}>
      <AbsoluteFill lang={lang} style={{ color: theme.palette.text, fontFamily }}>
        {children}
      </AbsoluteFill>
    </ThemeContext.Provider>
  );
};

/** Renders its children with another variant of the brand, such as "light" (paper). */
export const VariantScope: React.FC<{ variant?: VariantName; children: React.ReactNode }> = ({ variant, children }) => {
  const theme = useTheme();
  const wanted = variant ?? theme.variant;
  const value = useMemo<Theme>(() => {
    if (wanted === theme.variant) {
      return theme;
    }
    const palette = theme.palettes[wanted];
    if (!palette) {
      throw new Error(`brand.json has no variants.${wanted}; add it or drop variant="${wanted}".`);
    }
    return { ...theme, palette, variant: wanted, logoSrc: logoFor(theme.brand, wanted) };
  }, [theme, wanted]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export type Rect = { left: number; top: number; right: number; bottom: number };

export type Layout = {
  width: number;
  height: number;
  /** The explainer format, or null for any other size (16:9 still has a safe zone; other sizes get a 6% margin). */
  format: FormatName | null;
  /** The usable rectangle of the format. */
  safe: Rect;
  /** Horizontal centre of the safe rectangle: 502 in 9:16, 540 in 4:5. */
  centerX: number;
  /** Where scene content goes: inside the safe rectangle, clear of the chrome and the caption band. */
  content: Rect & { width: number; height: number; centerX: number };
  /** The reserved caption band, or null when scenes may use it. */
  captionBand: { top: number; bottom: number } | null;
  /** Where the small logo and progress bar sit. */
  chrome: { position: "top" | "bottom"; top: number; left: number; width: number };
};

const CHROME_HEIGHT = 84;
const GAP = 28;

/** Layout from the format's safe zone and the caption band option. */
export const computeLayout = (width: number, height: number, captionBandOption: boolean | undefined): Layout => {
  const format = formatOf(width, height);
  const zone = safeZoneOf(width, height);
  const margin = Math.round(Math.min(width, height) * 0.06);
  const safe: Rect = zone ? { ...zone.safe } : { left: margin, top: margin, right: width - margin, bottom: height - margin };
  const centerX = zone ? zone.centerX : width / 2;
  const reserveBand = zone ? (captionBandOption ?? zone.captionBandDefault) : false;
  const captionBand = zone && reserveBand ? { ...zone.captionBand } : null;
  const inset = format === "4x5" ? 40 : 0;
  const left = safe.left + inset;
  const right = safe.right - inset;
  const chromeAtBottom = format === "4x5" && !captionBand;
  const chrome = chromeAtBottom
    ? { position: "bottom" as const, top: safe.bottom - CHROME_HEIGHT + 8, left, width: right - left }
    : { position: "top" as const, top: safe.top + 8, left, width: right - left };
  const top = chromeAtBottom ? safe.top + 20 : safe.top + CHROME_HEIGHT + GAP;
  const bottom = captionBand ? captionBand.top - GAP : chromeAtBottom ? safe.bottom - CHROME_HEIGHT - GAP : safe.bottom - GAP;
  return {
    width,
    height,
    format,
    safe,
    centerX,
    content: { left, right, top, bottom, width: right - left, height: bottom - top, centerX: (left + right) / 2 },
    captionBand,
    chrome,
  };
};

export const useLayout = (): Layout => {
  const { width, height } = useVideoConfig();
  const { captionBand } = useTheme();
  return useMemo(() => computeLayout(width, height, captionBand), [width, height, captionBand]);
};
