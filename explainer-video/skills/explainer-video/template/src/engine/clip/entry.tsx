// The entry point that src/engine/cli/clips.mjs bundles. It registers only the clip
// compositions, so clips render in every project, also when src/Root.tsx (which is yours and
// never updated) does not list them.

import React from "react";
import { registerRoot } from "remotion";
import { ClipCompositions } from "./Compositions";

const ClipRoot: React.FC = () => <ClipCompositions />;

registerRoot(ClipRoot);
