import type { FeatureCollection } from 'geojson';
import type { StyleSpecification } from 'maplibre-gl';
import { type MapLayers, photoYearOf } from '@/model/mapLayers';
import {
  casingColor,
  markLayers,
  reliefLook,
  switchedLayers,
  terrainLayers,
  trailLayers,
} from '@/model/mapStyle';
import { markDirections } from '@/model/reliefScene';
import { contours, streams } from '@/model/terrain';
import { aerialCorners, places, trails } from '@/model/trailMap';
import { settledArrows, trailNetwork } from '@/model/trailNetwork';

/** The 3D view asks for every file through this made-up address, so nothing can go to the network. */
export const LOCAL = 'romp';
/** Past the edge of the bundled photo, and the sky. */
export const HAZE = '#AEBFC6';

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
const markedTrails = markDirections(trails, trailNetwork.trails);

export { casingColor, switchedLayers };

export const groundUrl = (layers: MapLayers) =>
  `${LOCAL}://image/${layers.ground === 'terrain' ? 'terrain' : `photo-${photoYearOf(layers)}`}`;

/** The layers of `mapStyle`, over the ground as a surface, in the form the 3D engine reads. */
export const reliefStyle = (
  layers: MapLayers,
  hillScale: number,
  tablet = false,
): StyleSpecification => ({
  version: 8,
  glyphs: `${LOCAL}://glyphs/{fontstack}/{range}`,
  sky: {
    'sky-color': HAZE,
    'horizon-color': HAZE,
    'fog-color': HAZE,
    'horizon-fog-blend': 0.5,
    'fog-ground-blend': 0.8,
  },
  terrain: { source: 'heights', exaggeration: hillScale },
  sources: {
    heights: {
      type: 'raster-dem',
      tiles: [`${LOCAL}://heights/{z}/{x}/{y}`],
      encoding: 'terrarium',
      tileSize: 512,
      minzoom: 11,
      // About the 2 m of the survey. Closer in, the same heights are stretched.
      maxzoom: 15,
      bounds: [
        aerialCorners.wide[3][0],
        aerialCorners.wide[3][1],
        aerialCorners.wide[1][0],
        aerialCorners.wide[1][1],
      ],
    },
    'photo-wide': {
      type: 'image',
      url: `${LOCAL}://image/photo-wide`,
      coordinates: aerialCorners.wide,
    },
    ground: {
      type: 'image',
      url: groundUrl(layers),
      coordinates: aerialCorners.detail,
    },
    contours: { type: 'geojson', data: contours },
    streams: { type: 'geojson', data: streams },
    trails: { type: 'geojson', data: markedTrails },
    arrows: { type: 'geojson', data: settledArrows },
    places: { type: 'geojson', data: places },
    trucks: { type: 'geojson', data: empty },
    obstacles: { type: 'geojson', data: empty },
    groups: { type: 'geojson', data: empty },
    scouted: { type: 'geojson', data: empty },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': HAZE },
    },
    {
      id: 'photo-wide',
      type: 'raster',
      source: 'photo-wide',
      // Always faded: past the survey the ground is drawn level, so it must not look like the rest.
      paint: {
        'raster-fade-duration': 0,
        'raster-saturation': -0.85,
        'raster-brightness-max': 0.7,
      },
    },
    {
      id: 'ground',
      type: 'raster',
      source: 'ground',
      paint: { 'raster-fade-duration': 0 },
    },
    ...terrainLayers,
    ...trailLayers({ look: reliefLook(tablet) }),
    ...markLayers(reliefLook(tablet)),
  ],
});
