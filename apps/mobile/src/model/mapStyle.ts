/**
 * What every map draws on top of the ground, written once for both renderers: MapLibre Native for the flat maps and
 * MapLibre GL JS for 3D and the web. A new feature is a source in `MapMarks` and its layers here.
 */
import { PALETTE } from '@romp/shared';
import type { FeatureCollection } from 'geojson';
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
} from 'maplibre-gl';
import { changeColors } from './changeColors.ts';
import {
  lineScale,
  markingLead,
  standardTrailStyle,
  textScale,
  trailPalettes,
  type TrailStyle,
} from './trailStyle.ts';

/** Matches the font bundled in assets/glyphs. */
const FONT = ['Noto Sans Medium'];
export const SIMULATED: string = PALETTE.simulatedFill.light;
const OLD = '#868E96';

/** Everything on a map that changes while the app runs. Both renderers get the same. */
export type MapMarks = {
  /** Other trucks in the group, each labeled with its age. */
  trucks: FeatureCollection;
  groups: FeatureCollection;
  obstacles: FeatureCollection;
  scouted: FeatureCollection;
};

/** Sizes, which differ with how far the map is from the reader's eyes. */
export type MapLook = {
  casingWidth: [number, number];
  lineWidth: [number, number];
  oneWayIcon: number;
  arrowIcon: [number, number];
  nameSize: number;
  placeSize: number;
  /** How much bigger than usual the other words and marks are drawn. */
  textScale: number;
  /** Names kept upright along the trail. Text laid on a tilted, winding trail cannot be read. */
  uprightNames: boolean;
  truck: { radius: number; stroke: number; text: number; offset: number };
  obstacle: { radius: number; text: number };
};

const FLAT = {
  // Wide at the far end: the dark edge is what sets a trail apart from pale ground.
  casingWidth: [6, 12],
  lineWidth: [2, 7],
  oneWayIcon: 0.35,
  arrowIcon: [0.22, 0.45],
  textScale: 1,
  truck: { radius: 9, stroke: 2.5, text: 13, offset: 1 },
} satisfies Partial<MapLook>;

export const flatLook = (driving: boolean, tablet: boolean): MapLook => {
  const nameSize = driving ? (tablet ? 22 : 17) : 12;

  return {
    ...FLAT,
    nameSize,
    placeSize: nameSize,
    uprightNames: driving,
    obstacle: tablet ? { radius: 13, text: 16 } : { radius: 11, text: 13 },
  };
};

export const reliefLook = (tablet: boolean): MapLook => ({
  casingWidth: [6.5, 16],
  lineWidth: [2.5, 10],
  oneWayIcon: 0.45,
  arrowIcon: [0.25, 0.5],
  // The same as the flat driving map on a tablet.
  nameSize: tablet ? 22 : 15,
  placeSize: tablet ? 22 : 14,
  textScale: 1,
  uprightNames: true,
  truck: { radius: 11, stroke: 3, text: 15, offset: 1.2 },
  obstacle: { radius: 12, text: 14 },
});

/** A map's sizes, with the trails as thick and the words and arrows as large as chosen. */
export const styledLook = (look: MapLook, style: TrailStyle): MapLook => {
  const line = lineScale[style.thickness];
  const text = textScale[style.textSize];
  const lineWidth: [number, number] = [
    look.lineWidth[0] * line,
    look.lineWidth[1] * line,
  ];
  // The dark edge keeps its width as the line grows.
  const casingWidth: [number, number] = [
    lineWidth[0] + look.casingWidth[0] - look.lineWidth[0],
    lineWidth[1] + look.casingWidth[1] - look.lineWidth[1],
  ];

  return {
    ...look,
    lineWidth,
    casingWidth,
    oneWayIcon: look.oneWayIcon * text,
    arrowIcon: [look.arrowIcon[0] * text, look.arrowIcon[1] * text],
    nameSize: look.nameSize * text,
    placeSize: look.placeSize * text,
    textScale: text,
    truck: { ...look.truck, text: look.truck.text * text },
    obstacle: { ...look.obstacle, text: look.obstacle.text * text },
  };
};

const EDGE = '#10160F';

/** With a white edge chosen, the chosen trail has one. With a glow, every edge stays dark. */
export const casingColor = (
  trailId: string | null,
  highlight: TrailStyle['highlight'] = 'edge',
): ['case', ['==', ['get', 'id'], string], string, string] => [
  'case',
  ['==', ['get', 'id'], trailId ?? ''],
  highlight === 'edge' ? '#FFFFFF' : EDGE,
  EDGE,
];

const byZoom = (
  from: number,
  to: number,
  [small, large]: [number, number],
): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  from,
  small,
  to,
  large,
];

const unlessSimulated = (
  color: string,
  simulated = SIMULATED,
): ExpressionSpecification => [
  'case',
  ['boolean', ['get', 'simulated'], false],
  simulated,
  color,
];

/** Old reports fade. */
const FADED: ExpressionSpecification = [
  'match',
  ['get', 'freshness'],
  'fresh',
  1,
  'aging',
  0.75,
  0.6,
];

const WATER = '#0B3D91';

/** Drawn over the ground and under the trails. */
export const terrainLayers: LayerSpecification[] = [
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
  // Water is the reverse of a trail, dark inside a pale edge, so it is never taken for one.
  {
    id: 'streams-edge',
    type: 'line',
    source: 'streams',
    paint: {
      'line-color': '#C5D9F0',
      // Fainter around the likely ones, which are many.
      'line-opacity': ['match', ['get', 'source'], 'usgs', 0.7, 0.4],
      'line-width': ['match', ['get', 'source'], 'usgs', 4.5, 3.5],
    },
  },
  {
    id: 'streams-likely',
    type: 'line',
    source: 'streams',
    filter: ['==', ['get', 'source'], 'lidar'],
    paint: {
      'line-color': WATER,
      'line-width': 2,
      'line-dasharray': [2, 1.5],
    },
  },
  {
    id: 'streams-mapped',
    type: 'line',
    source: 'streams',
    filter: ['==', ['get', 'source'], 'usgs'],
    paint: { 'line-color': WATER, 'line-width': 2.5 },
  },
];

type TrailOptions = {
  /** Sizes, from `styledLook`. */
  look: MapLook;
  /** Colors and the chosen trail's highlight. */
  style?: TrailStyle;
  selectedTrailId?: string | null;
  /** A trail already named somewhere else on the screen. */
  unnamedTrailId?: string | null;
};

/**
 * Arrows only where the whole trail has a settled direction, and `?` where something is known but not settled.
 * The trails must carry a `mark`, and the `arrows` source only `settledArrows`.
 */
export const trailLayers = ({
  look,
  style = standardTrailStyle,
  selectedTrailId = null,
  unnamedTrailId = null,
}: TrailOptions): LayerSpecification[] => {
  const colors = trailPalettes[style.colors];
  const lead = markingLead[style.markings];
  const oneWay: FilterSpecification = ['==', ['get', 'oneWay'], true];
  const unconfirmed: LayerSpecification = {
    id: 'trail-unconfirmed',
    type: 'symbol',
    source: 'trails',
    minzoom: 14 - lead,
    filter: ['==', ['get', 'mark'], 'unconfirmed'],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 130,
      'text-field': '?',
      'text-font': FONT,
      'text-size': 18 * look.textScale,
      'text-rotation-alignment': 'viewport',
      'text-pitch-alignment': 'viewport',
    },
    paint: {
      'text-color': '#FFD43B',
      'text-halo-color': EDGE,
      // Wide enough to stand out on a trail of the same yellow.
      'text-halo-width': 3,
    },
  };

  return [
    {
      // Always there, unseen unless chosen: a layer added later would cover the trails.
      id: 'trail-glow',
      type: 'line',
      source: 'trails',
      filter: ['==', ['get', 'id'], selectedTrailId ?? ''],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#FFF200',
        'line-opacity': style.highlight === 'glow' ? 0.9 : 0,
        'line-width': byZoom(13, 18, [
          look.casingWidth[0] + 12,
          look.casingWidth[1] + 20,
        ]),
        'line-blur': byZoom(13, 18, [4, 8]),
      },
    },
    {
      id: 'trail-casing',
      type: 'line',
      source: 'trails',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': casingColor(selectedTrailId, style.highlight),
        'line-width': byZoom(13, 18, look.casingWidth),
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
          colors.frozen.color,
          [
            'match',
            ['get', 'difficulty'],
            'easy',
            colors.easy.color,
            'moderate',
            colors.moderate.color,
            'hard',
            colors.hard.color,
            colors.unrated.color,
          ],
        ],
        'line-opacity': ['case', ['get', 'unconfirmed'], 0.55, 1],
        'line-width': byZoom(13, 18, look.lineWidth),
      },
    },
    {
      id: 'trail-one-way',
      type: 'symbol',
      source: 'trails',
      minzoom: 14 - lead,
      // `oneWay` means the line itself was drawn in the right direction.
      filter: ['all', oneWay, ['==', ['get', 'mark'], 'one-way']],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 70,
        'icon-image': 'one-way',
        'icon-size': look.oneWayIcon,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-rotation-alignment': 'map',
      },
    },
    {
      id: 'arrows',
      type: 'symbol',
      source: 'arrows',
      minzoom: 13.5 - lead,
      layout: {
        'icon-image': 'one-way',
        'icon-size': byZoom(13.5, 16, look.arrowIcon),
        // The icon points east; bearings start at north.
        'icon-rotate': ['-', ['get', 'bearing'], 90],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: 'trail-names',
      type: 'symbol',
      source: 'trails',
      minzoom: (look.uprightNames ? 14 : 14.5) - lead,
      filter: ['!=', ['get', 'id'], unnamedTrailId ?? ''],
      layout: {
        'text-field': ['get', 'name'],
        'text-font': FONT,
        'text-size': look.nameSize,
        ...(look.uprightNames
          ? {
              'symbol-placement': 'line' as const,
              'symbol-spacing': 450,
              'text-rotation-alignment': 'viewport' as const,
              'text-pitch-alignment': 'viewport' as const,
            }
          : {
              'symbol-placement': 'line-center' as const,
              'text-offset': [0, -1] as [number, number],
            }),
      },
      paint: {
        'text-color': '#FFFFFF',
        'text-halo-color': '#10160F',
        'text-halo-width': 1.5,
      },
    },
    // Last, so it is placed first: where a name wants the same spot, the name gives way.
    unconfirmed,
  ];
};

/** Everything above the trails, bottom first. */
export const markLayers = (look: MapLook): LayerSpecification[] => [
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
      'text-size': look.placeSize,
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
      'circle-color': unlessSimulated(PALETTE.junction.light),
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
      'text-size': 13 * look.textScale,
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
      'text-radial-offset': 1.5,
      'text-justify': 'auto',
    },
    paint: {
      'text-color': '#FFFFFF',
      'text-halo-color': unlessSimulated(PALETTE.junction.light),
      'text-halo-width': 2,
    },
  },
  {
    id: 'obstacle-dots',
    type: 'circle',
    source: 'obstacles',
    filter: ['get', 'reported'],
    paint: {
      'circle-radius': look.obstacle.radius,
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
      'text-size': look.obstacle.text,
      'text-variable-anchor': ['top', 'bottom'],
      'text-radial-offset': 1.2,
      // Where labels collide, the newest report keeps its label.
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
      'circle-radius': look.truck.radius,
      'circle-color': [
        'case',
        ['get', 'stale'],
        OLD,
        ['get', 'simulated'],
        SIMULATED,
        PALETTE.orange.light,
      ],
      // Old ones are gray like any other, so the ring still tells them apart.
      'circle-stroke-color': unlessSimulated('#FFFFFF', PALETTE.simulated.dark),
      'circle-stroke-width': look.truck.stroke,
    },
  },
  // Below the names, so these are placed after them and are the ones to give way.
  {
    id: 'truck-vehicles',
    type: 'symbol',
    source: 'trucks',
    layout: {
      'text-field': ['get', 'vehicle'],
      'text-font': FONT,
      'text-size': look.truck.text,
      // Under the dot first, because names prefer the space above it.
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
      'text-radial-offset': look.truck.offset,
      'text-justify': 'auto',
    },
    paint: {
      'text-color': '#FFFFFF',
      'text-halo-color': unlessSimulated('#7F2A09'),
      'text-halo-width': 2,
    },
  },
  {
    id: 'truck-names',
    type: 'symbol',
    source: 'trucks',
    layout: {
      'text-field': ['get', 'label'],
      'text-font': FONT,
      'text-size': look.truck.text,
      // Names of trucks parked together move apart, or give way.
      'text-variable-anchor': ['bottom', 'top', 'left', 'right'],
      'text-radial-offset': look.truck.offset,
      'text-justify': 'auto',
    },
    paint: {
      'text-color': '#FFFFFF',
      'text-halo-color': unlessSimulated('#7F2A09'),
      'text-halo-width': 2,
    },
  },
];

/** Layers each map layer switch shows or hides. */
export const switchedLayers = {
  trails: [
    'trail-glow',
    'trail-casing',
    'trail-line',
    'trail-one-way',
    'arrows',
    'trail-unconfirmed',
    'trail-names',
  ],
  contours: ['contours'],
  water: ['streams-edge', 'streams-likely', 'streams-mapped'],
} satisfies Record<string, string[]>;

/** Unchanged trails are thinner when seen from far out. */
const YEAR_WIDTH: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  13,
  ['case', ['==', ['get', 'change'], 'same'], 1.5, 3.5],
  18,
  8,
];

/** One year's trails, colored by what changed since the year before. As in the app's history view. */
export const historyLayers: LayerSpecification[] = [
  {
    id: 'year-casing',
    type: 'line',
    source: 'year',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#10160F',
      'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4, 18, 12],
    },
  },
  {
    id: 'year-line',
    type: 'line',
    source: 'year',
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
      // Changes draw on top of the trails they share ground with.
      'line-sort-key': ['case', ['==', ['get', 'change'], 'same'], 0, 1],
    },
    paint: {
      'line-color': [
        'match',
        ['get', 'change'],
        'new',
        changeColors.new,
        'rerouted',
        changeColors.rerouted,
        'renamed',
        changeColors.renamed,
        'split',
        changeColors.split,
        'dropped',
        changeColors.dropped,
        changeColors.same,
      ],
      'line-width': YEAR_WIDTH,
    },
  },
  {
    id: 'year-names',
    type: 'symbol',
    source: 'year',
    minzoom: 14,
    layout: {
      'symbol-placement': 'line-center',
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Medium'],
      'text-size': 12,
      'text-offset': [0, -1],
    },
    paint: {
      'text-color': '#FFFFFF',
      'text-halo-color': '#10160F',
      'text-halo-width': 1.5,
    },
  },
];
