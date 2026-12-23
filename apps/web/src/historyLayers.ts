import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { changeColors } from '@/model/trailHistory';

/** Unchanged trails are thinner when seen from far out. */
const LINE_WIDTH: ExpressionSpecification = [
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
      'line-width': LINE_WIDTH,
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
