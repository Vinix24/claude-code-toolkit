import type { CalculateMetadataFunction } from "remotion";
import { staticFile } from "remotion";
import { parseBrand, parseClipData, RefusedError } from "../model/validate.mjs";
import { assertBrandAssets } from "../brand/assets";
import { clipFrames, endCardFrames, type ClipProps } from "./Clip";

/** calculateMetadata for a clip: validates, checks the video and sets fps and duration. */
export const calculateClipMetadata: CalculateMetadataFunction<ClipProps> = async ({ props, abortSignal }) => {
  const brand = parseBrand(props.brand);
  const clip = parseClipData(props.clip);
  await assertBrandAssets(brand, abortSignal);
  const response = await fetch(staticFile(clip.src), { method: "HEAD", signal: abortSignal });
  if (!response.ok) {
    throw new RefusedError("Refused: the video of the clip is missing.", [
      `${clip.src} was not found in the public folder of this render (HTTP ${response.status}). Run \`clips prepare\` again.`,
    ]);
  }
  return {
    fps: clip.fps,
    durationInFrames: clipFrames(clip) + endCardFrames(brand, clip.fps),
    props: { ...props, brand, clip },
  };
};
