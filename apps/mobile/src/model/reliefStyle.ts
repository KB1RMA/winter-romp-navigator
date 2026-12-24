import type { FeatureCollection } from 'geojson';
import type { Map, StyleSpecification } from 'maplibre-gl';
import { type MapLayers, photoYearOf } from '@/model/mapLayers';
import {
  markLayers,
  reliefLook,
  styledLook,
  switchedLayers,
  terrainLayers,
  trailLayers,
} from '@/model/mapStyle';
import { markDirections } from '@/model/reliefScene';
import { contours, streams } from '@/model/terrain';
import { aerialCorners, places, trails } from '@/model/trailMap';
import { settledArrows, trailNetwork } from '@/model/trailNetwork';
import {
  groundBrightness,
  resolveTrailStyle,
  type TrailStyle,
} from '@/model/trailStyle';

/** The 3D view asks for every file through this made-up address, so nothing can go to the network. */
export const LOCAL = 'romp';
/** Past the edge of the bundled photo, and the sky. */
export const HAZE = '#AEBFC6';

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
const markedTrails = markDirections(trails, trailNetwork.trails);

export { switchedLayers };

/** Past the survey the ground is drawn level, so in 3D its photo always stays faded. */
export const WIDE_BRIGHTNESS = 0.7;

/** The trails and everything above them, as chosen. `useMap` and the 3D view also apply these to a running map. */
export const styledLayers = (
  style: TrailStyle,
  tablet: boolean,
  selectedTrailId: string | null,
) => {
  const look = styledLook(reliefLook(tablet), style);

  return [
    ...trailLayers({ look, style, selectedTrailId }),
    ...markLayers(look),
  ];
};

type PaintName = Parameters<Map['setPaintProperty']>[1];
type PaintValue = Parameters<Map['setPaintProperty']>[2];
type LayoutName = Parameters<Map['setLayoutProperty']>[1];
type LayoutValue = Parameters<Map['setLayoutProperty']>[2];

/** Brings a running map's trails, words and ground up to date, without adding or removing anything. */
export const applyTrailStyle = (
  map: Map,
  {
    style,
    tablet,
    selectedTrailId,
    wideBrightness,
  }: {
    style: TrailStyle;
    tablet: boolean;
    selectedTrailId: string | null;
    wideBrightness: number;
  },
) => {
  styledLayers(style, tablet, selectedTrailId).forEach((layer) => {
    // Names and values come from the layers themselves, which the engine types only one layer at a time.
    Object.entries(layer.paint ?? {}).forEach(([name, value]) => {
      map.setPaintProperty(layer.id, name as PaintName, value as PaintValue);
    });
    Object.entries(layer.layout ?? {}).forEach(([name, value]) => {
      map.setLayoutProperty(layer.id, name as LayoutName, value as LayoutValue);
    });
    if ('minzoom' in layer)
      map.setLayerZoomRange(layer.id, layer.minzoom ?? 0, layer.maxzoom ?? 24);
    if (layer.id === 'trail-glow' && 'filter' in layer)
      map.setFilter(layer.id, layer.filter);
  });
  const bright = groundBrightness[style.background];
  map.setPaintProperty('ground', 'raster-brightness-max', bright);
  map.setPaintProperty(
    'photo-wide',
    'raster-brightness-max',
    wideBrightness * bright,
  );
};

export const groundUrl = (layers: MapLayers) =>
  `${LOCAL}://image/${layers.ground === 'terrain' ? 'terrain' : `photo-${photoYearOf(layers)}`}`;

/** The layers of `mapStyle`, over the ground as a surface, in the form the 3D engine reads. */
export const reliefStyle = (
  layers: MapLayers,
  hillScale: number,
  tablet = false,
): StyleSpecification => {
  const style = resolveTrailStyle(layers.trailStyle);
  const bright = groundBrightness[style.background];

  return {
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
          'raster-brightness-max': WIDE_BRIGHTNESS * bright,
        },
      },
      {
        id: 'ground',
        type: 'raster',
        source: 'ground',
        paint: {
          'raster-fade-duration': 0,
          'raster-brightness-max': bright,
        },
      },
      ...terrainLayers,
      ...styledLayers(style, tablet, null),
    ],
  };
};
