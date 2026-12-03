// The render preset for every video this engine makes: H.264 in an MP4, CRF 20.

export const RENDER_PRESET = Object.freeze({
  codec: /** @type {"h264"} */ ("h264"),
  crf: 20,
  imageFormat: /** @type {"jpeg"} */ ("jpeg"),
  jpegQuality: 92,
  pixelFormat: /** @type {"yuv420p"} */ ("yuv420p"),
});
