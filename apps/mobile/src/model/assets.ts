/** Files bundled with the app, so the map works with no signal. */
export const aerialPhoto = require('../../assets/map/aerial.jpg') as number;
export const aerialPhotoWide =
  require('../../assets/map/aerial-wide.jpg') as number;
export const relief = require('../../assets/map/relief.jpg') as number;
export const oneWayArrow = require('../../assets/map/one-way.png') as number;

/** Map label glyphs, by the Unicode range each file covers. */
export const glyphRanges = {
  '0-255': require('../../assets/glyphs/0-255.pbf') as number,
  '8192-8447': require('../../assets/glyphs/8192-8447.pbf') as number,
};

/** For the 3D view: ground heights, and the map engine's background worker as a file. */
export const reliefHeights = require('../../assets/map/heights.bin') as number;
export const reliefWorker =
  require('../../assets/map/maplibre-worker.bin') as number;
