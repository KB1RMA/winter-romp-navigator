import type { FeatureCollection, LineString } from 'geojson';
import generated from '@/data/trails.generated.json';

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

/** Every map we have, oldest first. */
export const history = generated.history as unknown as YearMap[];

export const changeLabels: Record<TrailChange, string> = {
  new: 'New',
  rerouted: 'Rerouted',
  renamed: 'Renamed',
  split: 'Named section',
  dropped: 'Dropped',
  same: 'Unchanged',
};

export const changeColors: Record<TrailChange, string> = {
  new: '#51CF66',
  rerouted: '#FFD43B',
  renamed: '#74C0FC',
  split: '#74C0FC',
  dropped: '#FF6B6B',
  same: '#CED4DA',
};

/** Trails that differ from the year before, grouped by kind of change. */
export const changesIn = ({ trails }: YearMap) =>
  (Object.keys(changeLabels) as TrailChange[])
    .filter((change) => change !== 'same')
    .map((change) => ({
      change,
      trails: trails.features
        .map(({ properties }) => properties)
        .filter((trail) => trail.change === change),
    }))
    .filter(({ trails: changed }) => changed.length > 0);

export const describeChange = ({ name, change, was }: YearTrail) => {
  if (!was) return name;

  return change === 'split'
    ? `${name} (part of ${was})`
    : `${name} (was ${was})`;
};
