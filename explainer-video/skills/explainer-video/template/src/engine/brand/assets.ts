// Checks, inside the render, that the files brand.json points to exist. scripts/video.mjs
// checks the same before rendering; this second check catches a direct `npx remotion render`.

import { staticFile } from "remotion";
import type { Brand } from "../model/brand.mjs";
import { RefusedError } from "../model/validate.mjs";
import { findGoogleFont } from "./fonts";

const assertPublicFile = async (path: string, what: string, signal: AbortSignal) => {
  const response = await fetch(staticFile(path), { signal });
  if (!response.ok) {
    throw new RefusedError("Refused: a file named in brand.json is missing.", [
      `${what} "public/${path}" was not found (HTTP ${response.status}). Put the file there or correct the path in brand.json.`,
    ]);
  }
};

export const assertBrandAssets = async (brand: Brand, signal: AbortSignal) => {
  await assertPublicFile(brand.logo, "The logo", signal);
  if (brand.font.source === "google") {
    if (!findGoogleFont(brand.font.family)) {
      throw new RefusedError("Refused: the brand font is unknown.", [
        `brand.json > font.family: "${brand.font.family}" is not a Google Font known to @remotion/google-fonts. Check the spelling on fonts.google.com.`,
      ]);
    }
  } else {
    for (const file of brand.font.files) {
      await assertPublicFile(file.path, "The font file", signal);
    }
  }
};
