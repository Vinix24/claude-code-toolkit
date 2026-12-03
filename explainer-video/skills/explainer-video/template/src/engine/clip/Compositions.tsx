import React from "react";
import { Composition, Folder } from "remotion";
import { CLIP_FORMAT_NAMES } from "../model/clip.mjs";
import { SCREEN_FORMATS } from "../model/formats.mjs";
import { Clip } from "./Clip";
import { calculateClipMetadata } from "./metadata";

/** The clip compositions clip-9x16, clip-4x5 and clip-16x9, at the frame rate of the source. */
export const ClipCompositions: React.FC = () => (
  <Folder name="clips">
    {CLIP_FORMAT_NAMES.map((format) => (
      <Composition
        key={format}
        id={`clip-${format}`}
        component={Clip}
        width={SCREEN_FORMATS[format].width}
        height={SCREEN_FORMATS[format].height}
        calculateMetadata={calculateClipMetadata}
      />
    ))}
  </Folder>
);
