// A clip from a longer video, at the lowest level of editing: the picture, captions with the
// active word marked, a name line and a credit line, and optionally a quiet end card. No
// punch-ins, cards or counters. Where the format crops the sides (9:16 and 4:5 from a 16:9
// source) the crop follows, per camera shot, the face in view, without moving inside a shot.
//
// What shows is set in brand.json > clips (nameLine, creditLine, endCard) and
// brand.json > captions (how the active word is marked, size and place).

import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Brand } from "../model/brand.mjs";
import { CLIP_LINES, DEFAULT_END_CARD_SECONDS, frameShot, type ClipFormat } from "../model/clip.mjs";
import type { ClipData } from "../model/clip-schema.mjs";
import { captionBandAt, resolveCaptionStyle } from "../model/caption-style.mjs";
import { SCREEN_SAFE_ZONES, screenFormatOf } from "../model/formats.mjs";
import { bareUrl } from "../model/url.mjs";
import { BrandProvider, useLayout, useTheme } from "../brand/theme";
import { Backdrop } from "../components/Backdrop";
import { Logo } from "../components/Logo";
import { SafeZoneGuide } from "../layout/SafeZoneGuide";
import { CaptionLayer } from "../recording/CaptionLayer";

export type ClipProps = { brand?: Brand; clip?: ClipData; guides?: boolean };

const FADE_FRAMES = 6;

const frameOf = (ms: number, fps: number) => Math.round((ms / 1000) * fps);

/** Frames of the clip itself, without the end card. */
export const clipFrames = (clip: ClipData) => Math.max(1, frameOf(clip.durationMs, clip.fps));

/** Frames of the end card: zero unless brand.json > clips.endCard is on. */
export const endCardFrames = (brand: Brand, fps: number) =>
  brand.clips?.endCard ? Math.round((brand.clips.endCardSeconds ?? DEFAULT_END_CARD_SECONDS) * fps) : 0;

const Lines: React.FC<{ clip: ClipData; format: ClipFormat }> = ({ clip, format }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const theme = useTheme();
  const zone = SCREEN_SAFE_ZONES[format];
  const sizes = CLIP_LINES[format];
  const palette = theme.palettes.default;
  const style = resolveCaptionStyle(theme.brand, palette, format);
  // Above the captions when they sit at the bottom, otherwise where the caption band would be.
  const bottom = style.position === "bottom" ? captionBandAt(zone, "bottom", style.offsetY).top - sizes.gap : zone.captionBand.bottom;
  const name = theme.brand.clips?.nameLine === false ? null : clip.name;
  const credit = theme.brand.clips?.creditLine === false ? null : clip.credit;
  let nameOpacity = 0;
  if (name) {
    const from = frameOf(name.fromMs, fps);
    const to = frameOf(name.toMs, fps);
    nameOpacity = Math.min(
      interpolate(frame, [from, from + FADE_FRAMES], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      interpolate(frame, [to - FADE_FRAMES, to], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    );
  }
  if (!credit && nameOpacity === 0) {
    return null;
  }
  return (
    <div
      style={{
        position: "absolute",
        left: zone.safe.left,
        bottom: height - bottom,
        borderLeft: `${sizes.bar}px solid ${palette.accent}`,
        paddingLeft: 18,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontFamily: theme.fontFamily,
        textShadow: theme.faceShadow,
      }}
    >
      {name ? (
        <div style={{ fontWeight: 800, fontSize: sizes.name, lineHeight: 1.1, color: style.color, opacity: nameOpacity, height: nameOpacity === 0 ? 0 : undefined, overflow: "hidden" }}>
          {name.text}
        </div>
      ) : null}
      {credit ? <div style={{ fontWeight: 500, fontSize: sizes.credit, lineHeight: 1.2, color: theme.brand.captions?.color ? style.color : palette.muted }}>{credit}</div> : null}
    </div>
  );
};

/** A quiet end card: the logo, one line and the website, on the brand background. */
const EndCard: React.FC<{ clip: ClipData; format: ClipFormat }> = ({ clip, format }) => {
  const frame = useCurrentFrame();
  const { palette, brand } = useTheme();
  const { content, safe } = useLayout();
  const opacity = interpolate(frame, [0, FADE_FRAMES * 2], [0, 1], { extrapolateRight: "clamp" });
  const text = clip.closing?.text ?? brand.name;
  const url = clip.closing?.url ?? brand.website;
  const sizes = CLIP_LINES[format];
  return (
    <AbsoluteFill>
      <Backdrop />
      <div
        style={{
          position: "absolute",
          left: content.left,
          width: content.width,
          top: safe.top,
          height: safe.bottom - safe.top,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 36,
          textAlign: "center",
          opacity,
        }}
      >
        <Logo height={sizes.name * 3} maxWidth={content.width * 0.7} />
        <div style={{ fontWeight: 800, fontSize: sizes.name * 1.2, lineHeight: 1.15, color: palette.text, maxWidth: content.width }}>{text}</div>
        {url ? <div style={{ fontWeight: 600, fontSize: sizes.credit * 1.2, color: palette.accent }}>{bareUrl(url)}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

const Picture: React.FC<{ clip: ClipData; format: ClipFormat }> = ({ clip, format }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { palette } = useTheme();
  // A shot starts on the frame of the camera change: rounded to whole frames.
  const shot = [...clip.shots].reverse().find((s) => frame >= frameOf(s.fromMs, fps)) ?? clip.shots[0];
  const box = frameShot(shot, clip.source, format);
  const src = staticFile(clip.src);
  const style: React.CSSProperties = { position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height, maxWidth: "none" };
  const freezeFrame = frameOf(clip.freezeMs, fps);
  return (
    <AbsoluteFill style={{ backgroundColor: palette.background, overflow: "hidden" }}>
      {clip.segments.map((seg, i) => {
        const from = frameOf(seg.fromMs, fps);
        const duration = Math.max(1, frameOf(seg.toMs, fps) - from);
        return (
          <Sequence key={i} from={from} durationInFrames={duration} layout="none">
            <OffthreadVideo
              src={src}
              trimBefore={Math.round(seg.srcSec * fps)}
              // Two frames of fade in and out, so a join or the end does not click.
              volume={(f) => Math.max(0, Math.min(1, (f + 1) / 2, (duration - f) / 2))}
              style={style}
            />
          </Sequence>
        );
      })}
      {frame < freezeFrame ? (
        <Freeze frame={freezeFrame}>
          <OffthreadVideo src={src} muted trimBefore={Math.round(clip.segments[0].srcSec * fps)} style={style} />
        </Freeze>
      ) : null}
    </AbsoluteFill>
  );
};

export const Clip: React.FC<ClipProps> = ({ brand, clip, guides }) => {
  const { fps, width, height } = useVideoConfig();
  if (!brand || !clip) {
    throw new Error("A clip needs a brand and an edit. Render it with src/engine/cli/clips.mjs.");
  }
  const format = screenFormatOf(width, height);
  if (!format) {
    throw new Error(`A clip is 1080x1920, 1080x1350 or 1920x1080, not ${width}x${height}.`);
  }
  const main = clipFrames(clip);
  const card = endCardFrames(brand, fps);
  return (
    <BrandProvider brand={brand} lang={clip.lang}>
      <Sequence durationInFrames={main}>
        <Picture clip={clip} format={format} />
        <Lines clip={clip} format={format} />
      </Sequence>
      <CaptionLayer captions={clip.captions} endFrame={main} />
      {card > 0 ? (
        <Sequence from={main} durationInFrames={card}>
          <EndCard clip={clip} format={format} />
        </Sequence>
      ) : null}
      {guides ? <SafeZoneGuide /> : null}
    </BrandProvider>
  );
};
