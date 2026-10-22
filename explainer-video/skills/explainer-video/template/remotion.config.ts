// Settings for `npx remotion studio` and `npx remotion render`.
// scripts/video.mjs renders through the Node API and passes the same values itself.
import { Config } from "@remotion/cli/config";

Config.setCodec("h264");
Config.setCrf(20);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setOverwriteOutput(true);
