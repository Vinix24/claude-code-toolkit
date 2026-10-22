// Output formats, frame rates and safe zones. Every position in a scene comes from here,
// so no component invents its own margins.
//
// 9:16 is the combined safe zone of Instagram Reels, YouTube Shorts and TikTok: outside it
// the apps draw buttons, names and the caption. Its centre is x 502, not 540.
// 4:5 is the LinkedIn feed. LinkedIn draws less over a video; this format keeps a 60 px
// margin all round and 140 px at the bottom for the player controls. That bottom figure is
// an assumption, not a measurement.

export const FORMATS = /** @type {const} */ ({
  "4x5": { width: 1080, height: 1350, use: "LinkedIn feed" },
  "9x16": { width: 1080, height: 1920, use: "Reels, Shorts and TikTok" },
});

/** @typedef {keyof typeof FORMATS} FormatName */

export const FORMAT_NAMES = /** @type {FormatName[]} */ (Object.keys(FORMATS));

export const SUPPORTED_FPS = /** @type {const} */ ([30, 60]);
export const DEFAULT_FPS = /** @type {30} */ (30);

/**
 * @typedef {object} SafeZone
 * @property {number} width
 * @property {number} height
 * @property {{left: number, top: number, right: number, bottom: number}} safe  usable rectangle, in pixels from the top-left corner
 * @property {number} centerX           horizontal centre of the safe rectangle
 * @property {{top: number, bottom: number}} captionBand  where captions sit; the bottom is fixed
 * @property {boolean} captionBandDefault  whether scenes keep the caption band free by default
 * @property {{fontSize: number, minFontSize: number, maxWidth: number, maxLines: number, maxWordsPerPage: number}} captions
 */

/** @type {Record<FormatName, SafeZone>} */
export const SAFE_ZONES = {
  "9x16": {
    width: 1080,
    height: 1920,
    safe: { left: 65, top: 269, right: 940, bottom: 1248 },
    centerX: 502,
    captionBand: { top: 1050, bottom: 1200 },
    captionBandDefault: true,
    captions: { fontSize: 64, minFontSize: 52, maxWidth: 820, maxLines: 2, maxWordsPerPage: 3 },
  },
  "4x5": {
    width: 1080,
    height: 1350,
    safe: { left: 60, top: 60, right: 1020, bottom: 1210 },
    centerX: 540,
    captionBand: { top: 1030, bottom: 1170 },
    captionBandDefault: false,
    captions: { fontSize: 60, minFontSize: 50, maxWidth: 840, maxLines: 2, maxWordsPerPage: 5 },
  },
};

/**
 * The format whose size matches, or null for a size this engine has no safe zone for.
 * @param {number} width
 * @param {number} height
 * @returns {FormatName | null}
 */
export const formatOf = (width, height) => {
  for (const name of FORMAT_NAMES) {
    if (FORMATS[name].width === width && FORMATS[name].height === height) {
      return name;
    }
  }
  return null;
};

/**
 * Default number of words per caption page: 3 in 9:16, 5 in 4:5.
 * @param {FormatName} format
 */
export const defaultMaxWordsPerPage = (format) => SAFE_ZONES[format].captions.maxWordsPerPage;
