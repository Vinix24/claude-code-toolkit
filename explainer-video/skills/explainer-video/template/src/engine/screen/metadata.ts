import type { CalculateMetadataFunction } from "remotion";
import { staticFile } from "remotion";
import { parseBrand, parseScreenDemo, RefusedError } from "../model/validate.mjs";
import { screenTimeline } from "../model/screen-props.mjs";
import { assertBrandAssets } from "../brand/assets";
import type { ScreenDemoProps } from "./ScreenDemo";

/** calculateMetadata for a screen demo: validates, checks the recording and sets fps and duration. */
export const calculateScreenDemoMetadata: CalculateMetadataFunction<ScreenDemoProps> = async ({ props, abortSignal }) => {
  const brand = parseBrand(props.brand);
  const demo = parseScreenDemo(props.demo);
  await assertBrandAssets(brand, abortSignal);
  const response = await fetch(staticFile(demo.video.src), { method: "HEAD", signal: abortSignal });
  if (!response.ok) {
    throw new RefusedError("Refused: the recording of the screen demo is missing.", [
      `${demo.video.src} was not found in the public folder of this render (HTTP ${response.status}). Record it again with \`screen web\` or \`screen desktop\`.`,
    ]);
  }
  return {
    fps: demo.fps,
    durationInFrames: screenTimeline(demo, demo.fps).total,
    props: { ...props, brand, demo },
  };
};
