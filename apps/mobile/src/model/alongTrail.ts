/** Where a point lies along a trail's line. */
import type { LngLat } from './geo.ts';
import type { Network, NetworkTrail } from './network.ts';

const METERS_PER_DEGREE = 111_195;
/** Passes closer together than this along the line are one visit to the same spot. */
const SAME_VISIT_M = 60;

/** `at` is meters along the trail, and `distance` meters from it. */
export type Visit = { at: number; distance: number };

/** Every time a trail comes within `reach` meters of a point. One that loops may do so twice. */
export const visitsTo = (
  { line }: Pick<NetworkTrail, 'line'>,
  [lon, lat]: LngLat,
  reach: number,
): Visit[] => {
  const perLon = METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const points = line.map(([x, y]) => ({
    x: (x - lon) * perLon,
    y: (y - lat) * METERS_PER_DEGREE,
  }));

  return points.slice(1).reduce<{ along: number; visits: Visit[] }>(
    ({ along, visits }, b, index) => {
      const a = points[index] ?? b;
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const length = Math.hypot(dx, dy);
      const share =
        length === 0
          ? 0
          : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / length ** 2));
      const visit = {
        at: along + share * length,
        distance: Math.hypot(a.x + share * dx, a.y + share * dy),
      };
      const last = visits.at(-1);
      const next = { along: along + length };
      if (visit.distance > reach) return { ...next, visits };
      if (!last || visit.at - last.at > SAME_VISIT_M)
        return { ...next, visits: [...visits, visit] };

      return {
        ...next,
        visits:
          visit.distance < last.distance
            ? [...visits.slice(0, -1), visit]
            : visits,
      };
    },
    { along: 0, visits: [] },
  ).visits;
};

/** The trails that pass a point, nearest first. */
export const trailsAt = (
  { trails }: Pick<Network, 'trails'>,
  point: LngLat,
  reach: number,
) =>
  trails
    .flatMap((trail) =>
      visitsTo(trail, point, reach)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 1)
        .map(({ distance }) => ({ trail, distance })),
    )
    .sort((a, b) => a.distance - b.distance)
    .map(({ trail }) => trail);
