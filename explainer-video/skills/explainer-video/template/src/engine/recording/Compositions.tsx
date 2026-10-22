import React from "react";
import { Composition, Folder } from "remotion";
import { FORMATS, FORMAT_NAMES } from "../model/formats.mjs";
import { Recording } from "./Recording";
import { calculateRecordingMetadata } from "./metadata";

/** The recording compositions recording-4x5 and recording-9x16 (experimental). */
export const RecordingCompositions: React.FC = () => (
  <Folder name="recording">
    {FORMAT_NAMES.map((format) => (
      <Composition
        key={format}
        id={`recording-${format}`}
        component={Recording}
        width={FORMATS[format].width}
        height={FORMATS[format].height}
        calculateMetadata={calculateRecordingMetadata}
      />
    ))}
  </Folder>
);
