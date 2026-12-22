import type { PhotoYear } from '@/model/mapLayers';

/** Files bundled with the app, so the map works with no signal. */
export const aerialPhotos: Record<PhotoYear, number> = {
  '2023': require('../../assets/map/aerial-2023.jpg') as number,
  '2021': require('../../assets/map/aerial.jpg') as number,
  '2018': require('../../assets/map/aerial-2018.jpg') as number,
  '2015': require('../../assets/map/aerial-2015.jpg') as number,
  '2011': require('../../assets/map/aerial-2011.jpg') as number,
};
/** The sharpest year at its full detail, for up close. */
export const aerialTiles =
  require('../../assets/map/aerial-2023.pmtiles') as number;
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
