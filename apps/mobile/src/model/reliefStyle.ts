import type { FeatureCollection } from 'geojson';
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import { type MapLayers, photoYearOf } from '@/model/mapLayers';
import { markDirections } from '@/model/reliefScene';
import { contours, streams } from '@/model/terrain';
import { aerialCorners, places, trails } from '@/model/trailMap';
import { settledArrows, trailNetwork } from '@/model/trailNetwork';

/** The 3D view asks for every file through this made-up address, so nothing can go to the network. */
export const LOCAL = 'romp';
const FONT = ['Noto Sans Medium'];
/** Past the edge of the bundled photo, and the sky. */
export const HAZE = '#AEBFC6';
const SIMULATED = '#5F3DC4';
const OLD = '#868E96';

const FADED: ExpressionSpecification = [
  'match',
  ['get', 'freshness'],
  'fresh',
  1,
  'aging',
  0.75,
  0.6,
];

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
const markedTrails = markDirections(trails, trailNetwork.trails);

export const groundUrl = (layers: MapLayers) =>
  `${LOCAL}://image/${layers.ground === 'terrain' ? 'terrain' : `photo-${photoYearOf(layers)}`}`;

/** Layers each map layer switch shows or hides. */
export const switchedLayers = {
  trails: [
    'trail-casing',
    'trail-line',
    'trail-one-way',
    'arrows',
    'trail-unconfirmed',
    'trail-names',
  ],
  contours: ['contours'],
  water: ['streams-likely', 'streams-mapped'],
} satisfies Record<string, string[]>;

/** The chosen trail gets a white edge. */
export const casingColor = (
  trailId: string | null,
): ['case', ['==', ['get', 'id'], string], string, string] => [
  'case',
  ['==', ['get', 'id'], trailId ?? ''],
  '#FFFFFF',
  '#10160F',
];

/** The same colors and marks as the flat map, in the form the 3D engine reads. */
export const reliefStyle = (
  layers: MapLayers,
  hillScale: number,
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
    {
      id: 'contours',
      type: 'line',
      source: 'contours',
      paint: {
        'line-color': '#FFE8CC',
        'line-opacity': ['case', ['get', 'index'], 0.8, 0.5],
        'line-width': ['case', ['get', 'index'], 2, 1],
      },
    },
    {
      id: 'streams-likely',
      type: 'line',
      source: 'streams',
      filter: ['==', ['get', 'source'], 'lidar'],
      paint: {
        'line-color': '#4DABF7',
        'line-width': 2,
        'line-dasharray': [2, 1.5],
      },
    },
    {
      id: 'streams-mapped',
      type: 'line',
      source: 'streams',
      filter: ['==', ['get', 'source'], 'usgs'],
      paint: { 'line-color': '#228BE6', 'line-width': 3 },
    },
    {
      id: 'trail-casing',
      type: 'line',
      source: 'trails',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor(null),
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 5, 18, 16],
      },
    },
    {
      id: 'trail-line',
      type: 'line',
      source: 'trails',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'case',
          ['get', 'frozenOnly'],
          '#B2EBF2',
          [
            'match',
            ['get', 'difficulty'],
            'easy',
            '#37B24D',
            'moderate',
            '#339AF0',
            'hard',
            '#FF5252',
            '#FFC078',
          ],
        ],
        'line-opacity': ['case', ['get', 'unconfirmed'], 0.55, 1],
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2.5, 18, 10],
      },
    },
    {
      id: 'trail-one-way',
      type: 'symbol',
      source: 'trails',
      minzoom: 14,
      // As on the flat map, `oneWay` means the line itself was drawn in the right direction.
      filter: ['all', ['get', 'oneWay'], ['==', ['get', 'mark'], 'one-way']],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 70,
        'icon-image': 'one-way',
        'icon-size': 0.45,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-rotation-alignment': 'map',
      },
    },
    {
      id: 'arrows',
      type: 'symbol',
      source: 'arrows',
      minzoom: 13.5,
      layout: {
        'icon-image': 'one-way',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13.5, 0.25, 16, 0.5],
        // The icon points east; bearings start at north.
        'icon-rotate': ['-', ['get', 'bearing'], 90],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: 'trail-unconfirmed',
      type: 'symbol',
      source: 'trails',
      minzoom: 14,
      filter: ['==', ['get', 'mark'], 'unconfirmed'],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 130,
        'text-field': '?',
        'text-font': FONT,
        'text-size': 18,
        'text-rotation-alignment': 'viewport',
        'text-pitch-alignment': 'viewport',
      },
      paint: {
        'text-color': '#FFD43B',
        'text-halo-color': '#10160F',
        'text-halo-width': 2,
      },
    },
    {
      id: 'trail-names',
      type: 'symbol',
      source: 'trails',
      minzoom: 14,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 450,
        'text-field': ['get', 'name'],
        'text-font': FONT,
        'text-size': 15,
        'text-rotation-alignment': 'viewport',
        'text-pitch-alignment': 'viewport',
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#10160F',
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'scouted-line',
      type: 'line',
      source: 'scouted',
      paint: {
        'line-color': '#FFFFFF',
        'line-width': 4,
        'line-dasharray': [1.5, 1],
      },
    },
    {
      id: 'place-dots',
      type: 'circle',
      source: 'places',
      paint: {
        'circle-radius': 5,
        'circle-color': '#FFFFFF',
        'circle-stroke-color': '#10160F',
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'place-names',
      type: 'symbol',
      source: 'places',
      minzoom: 13.5,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FONT,
        'text-size': 14,
        'text-anchor': 'left',
        'text-offset': [0.8, 0],
        'text-optional': true,
      },
      paint: {
        'text-color': '#FFF3BF',
        'text-halo-color': '#10160F',
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'group-dots',
      type: 'circle',
      source: 'groups',
      paint: {
        'circle-radius': 16,
        'circle-color': ['case', ['get', 'simulated'], SIMULATED, '#1864AB'],
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-width': 2.5,
      },
    },
    {
      id: 'group-counts',
      type: 'symbol',
      source: 'groups',
      layout: {
        'text-field': ['get', 'trucks'],
        'text-font': FONT,
        'text-size': 15,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#FFFFFF' },
    },
    {
      id: 'group-names',
      type: 'symbol',
      source: 'groups',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': FONT,
        'text-size': 13,
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
        'text-radial-offset': 1.5,
        'text-justify': 'auto',
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': ['case', ['get', 'simulated'], SIMULATED, '#1864AB'],
        'text-halo-width': 2,
      },
    },
    {
      id: 'obstacle-dots',
      type: 'circle',
      source: 'obstacles',
      filter: ['get', 'reported'],
      paint: {
        'circle-radius': 12,
        'circle-color': ['get', 'color'],
        'circle-opacity': FADED,
        'circle-stroke-color': '#FFFFFF',
        'circle-stroke-opacity': FADED,
        'circle-stroke-width': 3,
      },
    },
    {
      id: 'obstacle-labels',
      type: 'symbol',
      source: 'obstacles',
      minzoom: 13,
      filter: ['get', 'reported'],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': FONT,
        'text-size': 14,
        'text-variable-anchor': ['top', 'bottom'],
        'text-radial-offset': 1.2,
        'symbol-sort-key': ['get', 'minutes'],
        'text-optional': true,
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-opacity': FADED,
        'text-halo-color': ['get', 'color'],
        'text-halo-width': 2,
      },
    },
    {
      id: 'truck-dots',
      type: 'circle',
      source: 'trucks',
      paint: {
        'circle-radius': 11,
        'circle-color': [
          'case',
          ['get', 'stale'],
          OLD,
          ['get', 'simulated'],
          SIMULATED,
          '#D9480F',
        ],
        // Old ones are gray like any other, so the ring still tells them apart.
        'circle-stroke-color': [
          'case',
          ['get', 'simulated'],
          '#B197FC',
          '#FFFFFF',
        ],
        'circle-stroke-width': 3,
      },
    },
    {
      id: 'truck-names',
      type: 'symbol',
      source: 'trucks',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': FONT,
        'text-size': 15,
        'text-variable-anchor': ['bottom', 'top', 'left', 'right'],
        'text-radial-offset': 1.2,
        'text-justify': 'auto',
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': ['case', ['get', 'simulated'], SIMULATED, '#7F2A09'],
        'text-halo-width': 2,
      },
    },
  ],
});
