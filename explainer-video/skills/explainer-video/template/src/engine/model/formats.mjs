// Output formats, frame rates and safe zones. Every position in a scene comes from here,
// so no component invents its own margins.
//
// 9:16 is the combined safe zone of Instagram Reels, YouTube Shorts and TikTok: outside it
// the apps draw buttons, names and the caption. Its centre is x 502, not 540.
// 4:5 is the LinkedIn feed. LinkedIn draws less over a video; this format keeps a 60 px
// margin all round and 140 px at the bottom for the player controls. That bottom figure is
// an assumption, not a measurement.
// 16:9 is only used by screen demos (YouTube, websites, slides). Its safe area is a 5% margin
// with a little more room at the bottom for player controls; also an assumption.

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

/** Screen demo formats: 16:9 for YouTube, websites and slides, plus the two social formats. */
export const SCREEN_FORMATS = /** @type {const} */ ({
  "16x9": { width: 1920, height: 1080, use: "YouTube, websites and presentations" },
  "4x5": FORMATS["4x5"],
  "9x16": FORMATS["9x16"],
});

/** @typedef {keyof typeof SCREEN_FORMATS} ScreenFormatName */

export const SCREEN_FORMAT_NAMES = /** @type {ScreenFormatName[]} */ (Object.keys(SCREEN_FORMATS));

/** @type {SafeZone} */
export const LANDSCAPE_SAFE_ZONE = {
  width: 1920,
  height: 1080,
  safe: { left: 96, top: 54, right: 1824, bottom: 1016 },
  centerX: 960,
  captionBand: { top: 870, bottom: 996 },
  captionBandDefault: false,
  captions: { fontSize: 56, minFontSize: 44, maxWidth: 1400, maxLines: 2, maxWordsPerPage: 7 },
};

/** Safe zones of the screen demo formats. */
export const SCREEN_SAFE_ZONES = /** @type {Record<ScreenFormatName, SafeZone>} */ ({
  "16x9": LANDSCAPE_SAFE_ZONE,
  "4x5": SAFE_ZONES["4x5"],
  "9x16": SAFE_ZONES["9x16"],
});

/**
 * The screen demo format whose size matches, or null.
 * @param {number} width
 * @param {number} height
 * @returns {ScreenFormatName | null}
 */
export const screenFormatOf = (width, height) => {
  for (const name of SCREEN_FORMAT_NAMES) {
    if (SCREEN_FORMATS[name].width === width && SCREEN_FORMATS[name].height === height) {
      return name;
    }
  }
  return null;
};

/**
 * The safe zone for a frame size: the explainer formats and 16:9, or null for any other size.
 * @param {number} width
 * @param {number} height
 * @returns {SafeZone | null}
 */
export const safeZoneOf = (width, height) => {
  const format = screenFormatOf(width, height);
  return format ? SCREEN_SAFE_ZONES[format] : null;
};
