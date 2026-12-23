import {
  type TrailColors,
  trailPalettes,
  type TrailStyle,
} from './trailStyle.ts';

const MEANINGS: Record<keyof TrailColors, string> = {
  easy: 'Easy',
  moderate: 'Moderate',
  hard: 'Hard',
  unrated: 'Not rated',
  frozen: 'Frozen ground only',
};

export type LegendEntry = { color: string; name: string; meaning: string };

/** What each color on the map means. Kinds drawn alike share an entry. */
export const trailLegend = (colors: TrailStyle['colors']): LegendEntry[] => {
  const palette: TrailColors = trailPalettes[colors];
  const kinds = Object.keys(MEANINGS) as (keyof TrailColors)[];
  const alike = (kind: keyof TrailColors) =>
    kinds.filter((other) => palette[other].color === palette[kind].color);

  return kinds
    .filter((kind) => alike(kind)[0] === kind)
    .map((kind) => ({
      ...palette[kind],
      meaning: alike(kind).length > 1 ? 'All other trails' : MEANINGS[kind],
    }));
};
