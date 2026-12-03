// The clock and the fade of a scene. In a storyboard every scene is wrapped in SceneShell.
// Used on its own, a scene goes in <PlaceScene>, which adds the Sequence and the shell.
// The first scene is fully visible on frame 0, because LinkedIn may use that frame as the
// thumbnail. The last scene does not fade out, so the video ends on the closing card.

import React, { createContext, useContext } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { ENTER_SECONDS, EXIT_SECONDS } from "../model/timeline.mjs";
import { inOut, out, ramp } from "./motion";

export type SceneClock = {
  /** Seconds since the scene started. */
  t: number;
  /** Length of the scene in seconds. */
  duration: number;
  /** True for the first scene: its main elements are already in place on frame 0. */
  first: boolean;
  last: boolean;
};

const ClockContext = createContext<SceneClock | null>(null);

/**
 * The scene's clock. Outside a SceneShell it falls back to the current frame and the
 * duration of the composition, so a scene never breaks; PlaceScene gives the right clock.
 */
export const useSceneClock = (): SceneClock => {
  const clock = useContext(ClockContext);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  return clock ?? { t: frame / fps, duration: durationInFrames / fps, first: false, last: false };
};

/**
 * Entrance progress for an element that starts at `at` seconds. In the first scene an
 * element due at the very start is shown at once, so frame 0 is never empty.
 */
export const useEnter = (at: number, length = 0.5): number => {
  const { t, first } = useSceneClock();
  if (first && at <= 0.05) {
    return 1;
  }
  return ramp(t, at, at + length, 0, 1, out);
};

export const SceneShell: React.FC<{
  durationInFrames: number;
  first?: boolean;
  last?: boolean;
  children: React.ReactNode;
}> = ({ durationInFrames, first = false, last = false, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const duration = durationInFrames / fps;
  const fadeIn = first ? 1 : ramp(t, 0, ENTER_SECONDS, 0, 1, out);
  const fadeOut = last ? 1 : ramp(t, duration - EXIT_SECONDS, duration, 1, 0, inOut);
  const opacity = Math.min(fadeIn, fadeOut);
  const lift = (1 - fadeIn) * 24 - (1 - fadeOut) * 16;
  return (
    <ClockContext.Provider value={{ t, duration, first, last }}>
      <AbsoluteFill style={{ opacity, transform: `translateY(${lift}px)` }}>{children}</AbsoluteFill>
    </ClockContext.Provider>
  );
};

/**
 * Puts one scene on your own timeline, for example over a video: a Sequence plus the
 * scene's clock and fade.
 *
 *   <PlaceScene from={90} durationInFrames={150}>
 *     <ChecklistScene title="Three checks" items={["One", "Two", "Three"]} variant="light" background />
 *   </PlaceScene>
 */
export const PlaceScene: React.FC<{
  from: number;
  durationInFrames: number;
  /** Show the scene complete on its first frame instead of fading in. */
  first?: boolean;
  /** Do not fade out at the end. */
  last?: boolean;
  name?: string;
  children: React.ReactNode;
}> = ({ from, durationInFrames, first, last, name, children }) => (
  <Sequence from={from} durationInFrames={durationInFrames} name={name}>
    <SceneShell durationInFrames={durationInFrames} first={first} last={last}>
      {children}
    </SceneShell>
  </Sequence>
);
