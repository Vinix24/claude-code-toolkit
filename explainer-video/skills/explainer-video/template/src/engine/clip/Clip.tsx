// A clip from a longer video, at the lowest level of editing: the picture, captions with the
// active word marked, a name line and a credit line, and optionally a quiet end card. No
// punch-ins, cards or counters. Where the format crops the sides (9:16 and 4:5 from a 16:9
// source) the crop follows, per camera shot, the face in view, without moving inside a shot.
//
// What shows is set in brand.json > clips (nameLine, creditLine, endCard) and
// brand.json > captions (how the active word is marked, size and place).

import React from "react";
import { AbsoluteFill, Easing, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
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

export type ClipProps = {
  brand?: Brand;
  clip?: ClipData;
  guides?: boolean;
  /** Without sound, for a clip that is used as a picture under other audio. */
  muted?: boolean;
};

const FADE_FRAMES = 6;

const frameOf = (ms: number, fps: number) => Math.round((ms / 1000) * fps);

/** Frames of the clip itself, without the end card. */
export const clipFrames = (clip: ClipData) => Math.max(1, frameOf(clip.durationMs, clip.fps));

/** Frames of the end card: zero unless brand.json > clips.endCard is on. */
export const endCardFrames = (brand: Brand, fps: number) =>
  brand.clips?.endCard ? Math.round((brand.clips.endCardSeconds ?? DEFAULT_END_CARD_SECONDS) * fps) : 0;

const NAME_FRAMES = 9;

/**
 * The name lines and the credit line. A name slides in from the left when its person comes
 * into view and slides out again; the credit line stays. The first frame shows the credit
 * line complete, because it may be used as the thumbnail.
 */
const Lines: React.FC<{ clip: ClipData; format: ClipFormat }> = ({ clip, format }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const theme = useTheme();
  const zone = SCREEN_SAFE_ZONES[format];
  const scale = theme.brand.clips?.lineScale ?? 1;
  const base = CLIP_LINES[format];
  const sizes = { name: Math.round(base.name * scale), credit: Math.round(base.credit * scale), bar: base.bar, gap: base.gap };
  const palette = theme.palettes.default;
  const style = resolveCaptionStyle(theme.brand, palette, format);
  // Above the captions when they sit at the bottom, otherwise where the caption band would be.
  const bottom = style.position === "bottom" ? captionBandAt(zone, "bottom", style.offsetY).top - sizes.gap : zone.captionBand.bottom;
  const names = theme.brand.clips?.nameLine === false ? [] : [clip.name, clip.otherName].filter((n): n is NonNullable<typeof n> => Boolean(n));
  const credit = theme.brand.clips?.creditLine === false ? null : clip.credit;
  const shown = names
    .map((name) => {
      const from = frameOf(name.fromMs, fps);
      const to = frameOf(name.toMs, fps);
      const ease = { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) } as const;
      return { text: name.text, progress: Math.min(interpolate(frame, [from, from + NAME_FRAMES], [0, 1], ease), interpolate(frame, [to - NAME_FRAMES, to], [1, 0], ease)) };
    })
    .filter((n) => n.progress > 0);
  if (!credit && shown.length === 0) {
    return null;
  }
  const nameHeight = Math.round(sizes.name * 1.2) + Math.round(sizes.credit * 0.35);
  return (
    <div
      style={{
        position: "absolute",
        left: zone.safe.left,
        bottom: height - bottom,
        maxWidth: zone.safe.right - zone.safe.left,
        borderLeft: `${sizes.bar}px solid ${palette.accent}`,
        paddingLeft: 18,
        display: "flex",
        flexDirection: "column",
        fontFamily: theme.fontFamily,
        textShadow: theme.faceShadow,
      }}
    >
      {shown.map((name) => (
        <div key={name.text} style={{ height: nameHeight * name.progress, overflow: "hidden" }}>
          <div
            style={{
              fontWeight: 800,
              fontSize: sizes.name,
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              color: style.color,
              opacity: name.progress,
              transform: `translateX(${(name.progress - 1) * 36}px)`,
            }}
          >
            {name.text}
          </div>
        </div>
      ))}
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

const Picture: React.FC<{ clip: ClipData; format: ClipFormat; muted?: boolean }> = ({ clip, format, muted }) => {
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
              muted={muted}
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

export const Clip: React.FC<ClipProps> = ({ brand, clip, guides, muted }) => {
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
        <Picture clip={clip} format={format} muted={muted} />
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
