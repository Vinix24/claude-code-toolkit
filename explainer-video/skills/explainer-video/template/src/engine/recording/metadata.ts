import type { CalculateMetadataFunction } from "remotion";
import { staticFile } from "remotion";
import { parseBrand, parseEdit, RefusedError } from "../model/validate.mjs";
import { assertBrandAssets } from "../brand/assets";
import { recordingTimeline, type RecordingProps } from "./Recording";

/** calculateMetadata for a recording edit: validates, checks the clips and sets fps and duration. */
export const calculateRecordingMetadata: CalculateMetadataFunction<RecordingProps> = async ({ props, abortSignal }) => {
  const brand = parseBrand(props.brand);
  const edit = parseEdit(props.edit);
  await assertBrandAssets(brand, abortSignal);
  for (const clip of edit.clips) {
    if (/^https?:\/\//i.test(clip.src)) {
      continue;
    }
    const response = await fetch(staticFile(clip.src), { method: "HEAD", signal: abortSignal });
    if (!response.ok) {
      throw new RefusedError("Refused: a clip of the edit is missing.", [
        `${clip.src} was not found in the public folder of this render (HTTP ${response.status}). Run \`recordings prepare\` again.`,
      ]);
    }
  }
  return {
    fps: edit.fps,
    durationInFrames: recordingTimeline(edit, edit.fps).total,
    props: { ...props, brand, edit },
  };
};
