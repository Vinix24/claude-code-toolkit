// Word captions in the caption band of the format, with the active word marked.
// - pages of at most N words (3 in 9:16, 5 in 4:5, 7 in 16:9 by default), at most two lines;
// - the font shrinks from the format's size to its minimum when a page does not fit;
// - centred on the safe zone's centre (x 502 in 9:16), bottom fixed to the band's bottom;
// - inactive words: text colour with the brand's face shadow on video ("face"), or the
//   card variant's text colour on a card ("card"); no box behind the whole line;
// - the active word is marked the way brand.json > captions.highlight says: a filled box
//   (the default, in the accent colour), the word in a colour, an underline, or no mark;
//   the space before a word stays outside the mark;
// - brand.json > captions also sets weight, uppercase, scale, position, offsetY and the
//   words per page. A prop on this component wins over the brand.

import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { fitTextOnNLines } from "@remotion/layout-utils";
import type { Caption } from "@remotion/captions";
import { DEFAULT_COMBINE_MS, paginateCaptions } from "../model/captions.mjs";
import { safeZoneOf, screenFormatOf } from "../model/formats.mjs";
import { captionBandAt, resolveCaptionStyle } from "../model/caption-style.mjs";
import type { VariantName } from "../model/palette.mjs";
import { useTheme } from "../brand/theme";

export type CaptionSurface = "face" | "card";

/** A surface from a frame on, until the next range starts (or until `to`). */
export type SurfaceRange = { from: number; to?: number; surface: CaptionSurface };

export type CaptionLayerProps = {
  /** Captions in milliseconds on this composition's timeline (the cut timeline). */
  captions: readonly Caption[];
  /** Words per page. Default: brand.json > captions.maxWordsPerPage, else 3 in 9:16, 5 in 4:5, 7 in 16:9. */
  maxWordsPerPage?: number;
  combineWithinMs?: number;
  /** From this frame on no captions are shown, for example during the closing card. */
  endFrame?: number;
  /** What is behind the captions: a face on video, or a card. A list switches per frame range. */
  surface?: CaptionSurface | readonly SurfaceRange[];
  /** The variant whose text colour is used on a card. Default: "light" when the brand has it. */
  cardVariant?: VariantName;
  fontSize?: number;
  minFontSize?: number;
  maxWidth?: number;
  maxLines?: number;
  /** The band captions sit in; the bottom is fixed. Default: the format's caption band. */
  band?: { top: number; bottom: number };
  /** Horizontal centre. Default: the centre of the format's safe zone. */
  centerX?: number;
  fontWeight?: number;
};

const surfaceAt = (surface: CaptionLayerProps["surface"], frame: number): CaptionSurface => {
  if (surface === undefined) {
    return "face";
  }
  if (typeof surface === "string") {
    return surface;
  }
  let current: CaptionSurface = "face";
  for (const range of surface) {
    if (frame >= range.from && (range.to === undefined || frame < range.to)) {
      current = range.surface;
    }
  }
  return current;
};

export const CaptionLayer: React.FC<CaptionLayerProps> = ({
  captions,
  maxWordsPerPage,
  combineWithinMs = DEFAULT_COMBINE_MS,
  endFrame,
  surface,
  cardVariant,
  fontSize,
  minFontSize,
  maxWidth,
  maxLines,
  band,
  centerX,
  fontWeight,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const theme = useTheme();
  const format = screenFormatOf(width, height);
  const zone = safeZoneOf(width, height);
  const style = useMemo(() => resolveCaptionStyle(theme.brand, theme.palettes.default, format), [theme.brand, theme.palettes.default, format]);
  if (!zone && (!band || centerX === undefined || maxWordsPerPage === undefined)) {
    throw new Error(
      `CaptionLayer has no safe zone for ${width}x${height}. Pass band, centerX and maxWordsPerPage, or use 1080x1920, 1080x1350 or 1920x1080.`,
    );
  }
  const defaults = zone
    ? { ...zone.captions, band: captionBandAt(zone, style.position, style.offsetY), centerX: zone.centerX }
    : { fontSize: 60, minFontSize: 48, maxWidth: Math.round(width * 0.78), maxLines: 2, maxWordsPerPage: 3, band: { top: 0, bottom: height }, centerX: width / 2 };
  const words = maxWordsPerPage ?? style.maxWordsPerPage ?? defaults.maxWordsPerPage;
  const pages = useMemo(() => paginateCaptions(captions, { maxWordsPerPage: words, combineWithinMs }), [captions, words, combineWithinMs]);

  if (endFrame !== undefined && frame >= endFrame) {
    return null;
  }
  const nowMs = (frame / fps) * 1000;
  const page = pages.find((p) => nowMs >= p.startMs && nowMs < p.startMs + p.durationMs);
  if (!page) {
    return null;
  }

  const bandBox = band ?? defaults.band;
  const center = centerX ?? defaults.centerX;
  const boxWidth = maxWidth ?? defaults.maxWidth;
  const lines = maxLines ?? defaults.maxLines;
  const maxSize = fontSize ?? Math.round(defaults.fontSize * style.scale);
  const minSize = minFontSize ?? Math.round(defaults.minFontSize * style.scale);
  const weight = fontWeight ?? style.weight;
  const fitted = fitTextOnNLines({
    text: style.uppercase ? page.text.toUpperCase() : page.text,
    maxLines: lines,
    maxBoxWidth: boxWidth * 0.94,
    fontFamily: theme.fontFamily,
    fontWeight: weight,
    maxFontSize: maxSize,
    validateFontIsLoaded: false,
  }).fontSize;
  const size = Math.max(minSize, Math.min(maxSize, fitted));

  const onCard = surfaceAt(surface, frame) === "card";
  const cardPalette = theme.palettes[cardVariant ?? (theme.palettes.light ? "light" : "default")] ?? theme.palettes.default;
  const inactiveColor = onCard ? cardPalette.text : style.color;
  const mark = style.highlight;
  const inactiveStyle: React.CSSProperties = { color: inactiveColor, textShadow: onCard ? "none" : theme.faceShadow, padding: "0 0.16em" };
  const activeStyle: React.CSSProperties =
    mark.style === "box"
      ? {
          background: mark.color,
          color: mark.textColor,
          borderRadius: mark.radius,
          padding: "0 0.16em",
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }
      : mark.style === "color"
        ? { ...inactiveStyle, color: mark.textColor }
        : mark.style === "underline"
          ? {
              ...inactiveStyle,
              textDecorationLine: "underline",
              textDecorationColor: mark.color,
              textDecorationThickness: mark.thickness,
              textUnderlineOffset: "0.16em",
            }
          : inactiveStyle;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: center - boxWidth / 2,
          width: boxWidth,
          bottom: height - bandBox.bottom,
          maxHeight: bandBox.bottom - bandBox.top + size,
          display: "flex",
          justifyContent: "center",
          textAlign: "center",
          fontFamily: theme.fontFamily,
          fontWeight: weight,
          fontSize: size,
          lineHeight: mark.style === "underline" ? 1.25 : 1.1,
          textTransform: style.uppercase ? "uppercase" : "none",
        }}
      >
        <div>
          {page.tokens.map((token, i) => {
            const match = /^(\s*)(.*)$/s.exec(token.text);
            const lead = match ? match[1] : "";
            const word = match ? match[2] : token.text;
            const active = nowMs >= token.fromMs && nowMs < token.toMs;
            return (
              <React.Fragment key={i}>
                {i > 0 && lead === "" ? " " : lead}
                <span style={active ? activeStyle : inactiveStyle}>
                  {word}
                </span>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
