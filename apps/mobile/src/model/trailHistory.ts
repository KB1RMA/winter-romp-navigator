import type { FeatureCollection, LineString } from 'geojson';

export type TrailChange =
  'same' | 'new' | 'rerouted' | 'renamed' | 'split' | 'dropped';

export type YearTrail = {
  id: string;
  name: string;
  notes: string;
  change: TrailChange;
  /** What it was called, or was part of, the year before. */
  was: string | null;
};

export type YearMap = {
  year: number;
  /** The earlier map its changes are measured from, or null for the first. */
  comparedTo: number | null;
  trails: FeatureCollection<LineString, YearTrail>;
};
