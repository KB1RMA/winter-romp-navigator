/** The trails as a list: which to show, and in what order. */
import type { TrailDrives } from './driven.ts';

export type ListFilter = 'all' | 'driven' | 'not-driven';
export type ListSort = 'name' | 'newest' | 'longest';

export type ListedTrail = {
  id: string;
  name: string;
  miles: number;
  mapYears: number[];
};

const comparisons: Record<
  ListSort,
  (a: ListedTrail, b: ListedTrail) => number
> = {
  name: () => 0,
  newest: (a, b) => (b.mapYears[0] ?? 0) - (a.mapYears[0] ?? 0),
  longest: (a, b) => b.miles - a.miles,
};

export const listTrails = <T extends ListedTrail>(
  trails: T[],
  drives: Map<string, TrailDrives>,
  filter: ListFilter,
  sort: ListSort,
): T[] =>
  trails
    .filter(({ id }) => {
      const driven = (drives.get(id)?.years.length ?? 0) > 0;

      return filter === 'all' || driven === (filter === 'driven');
    })
    .sort((a, b) => comparisons[sort](a, b) || a.name.localeCompare(b.name));
