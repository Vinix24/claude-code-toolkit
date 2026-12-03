// The entry point that src/engine/cli/screen.mjs bundles. It registers only the screen demo
// compositions, so screen demos render in every project, also when src/Root.tsx (which is
// yours and never updated) does not list them.

import React from "react";
import { registerRoot } from "remotion";
import { ScreenCompositions } from "./Compositions";

const ScreenRoot: React.FC = () => <ScreenCompositions />;

registerRoot(ScreenRoot);
