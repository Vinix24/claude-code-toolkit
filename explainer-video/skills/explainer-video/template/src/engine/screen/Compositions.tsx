import React from "react";
import { Composition, Folder } from "remotion";
import { SCREEN_FORMATS, SCREEN_FORMAT_NAMES } from "../model/formats.mjs";
import { ScreenDemo } from "./ScreenDemo";
import { calculateScreenDemoMetadata } from "./metadata";

/** The screen demo compositions screen-16x9, screen-4x5 and screen-9x16. */
export const ScreenCompositions: React.FC = () => (
  <Folder name="screen">
    {SCREEN_FORMAT_NAMES.map((format) => (
      <Composition
        key={format}
        id={`screen-${format}`}
        component={ScreenDemo}
        width={SCREEN_FORMATS[format].width}
        height={SCREEN_FORMATS[format].height}
        calculateMetadata={calculateScreenDemoMetadata}
      />
    ))}
  </Folder>
);
