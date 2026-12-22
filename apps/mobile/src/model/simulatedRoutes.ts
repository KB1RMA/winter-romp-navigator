import type { SimulatedRoute } from '@romp/shared';
import { distanceMeters, type LngLat } from './geo.ts';

type Trail = {
  properties: {
    id: string;
    oneWay: boolean;
    direction: 'one-way' | 'mixed' | 'disputed' | 'unmarked';
    frozenOnly: boolean;
    unconfirmed: boolean;
  };
  geometry: { coordinates: LngLat[] };
};
type Arrow = {
  properties: { trailId: string; bearing: number };
  geometry: { coordinates: number[] };
};
type Leg = SimulatedRoute & { id: string };
type Chain = { ids: string[]; line: LngLat[]; oneWay: boolean; meters: number };

/** Trails that end this close together lead into each other. */
const JOINS_M = 25;
/** Long enough to be worth watching. */
const ENOUGH_M = 1_200;
const MAX_TRAILS = 8;
/** The most the server takes. */
const MAX_ROUTES = 8;

const metersOf = (line: LngLat[]) =>
  line
    .slice(1)
    .reduce(
      (sum, point, index) => sum + distanceMeters(line[index] ?? point, point),
      0,
    );

/** East and north from one point to another, on a flat map. */
const vector = ([lon1, lat1]: LngLat, [lon2, lat2]: LngLat) => ({
  x: (lon2 - lon1) * Math.cos((lat1 * Math.PI) / 180),
  y: lat2 - lat1,
});

/** Whether an arrow next to a line points the way the line was drawn. */
const agrees = (line: LngLat[], { properties, geometry }: Arrow) => {
  const [lon = 0, lat = 0] = geometry.coordinates;
  const [nearest] = line
    .slice(1)
    .map((to, index) => {
      const from = line[index] ?? to;
      const along = vector(from, to);
      const arrow = vector(from, [lon, lat]);
      const size = along.x ** 2 + along.y ** 2;
      const share = size
        ? Math.min(
            1,
            Math.max(0, (arrow.x * along.x + arrow.y * along.y) / size),
          )
        : 0;

      return {
        along,
        away: Math.hypot(arrow.x - along.x * share, arrow.y - along.y * share),
      };
    })
    .filter(({ along }) => along.x !== 0 || along.y !== 0)
    .sort((a, b) => a.away - b.away);
  const bearing = (properties.bearing * Math.PI) / 180;

  return nearest
    ? nearest.along.x * Math.sin(bearing) +
        nearest.along.y * Math.cos(bearing) >
        0
    : null;
};

/** The ways a trail may be driven. None when its direction is not settled. */
const waysAlong = (
  { properties, geometry: { coordinates: line } }: Trail,
  arrows: Arrow[],
): Leg[] => {
  const { id, oneWay, direction, frozenOnly, unconfirmed } = properties;
  if (frozenOnly || unconfirmed || line.length < 2) return [];
  const drawn = { id, line, oneWay: true };
  const reversed = { id, line: [...line].reverse(), oneWay: true };
  if (oneWay) return [drawn];
  if (direction === 'unmarked')
    return [drawn, reversed].map((leg) => ({ ...leg, oneWay: false }));
  if (direction !== 'one-way') return [];
  // Its direction comes from the arrows, and the line may be drawn against them.
  const votes = arrows
    .filter((arrow) => arrow.properties.trailId === id)
    .map((arrow) => agrees(line, arrow));
  if (votes.length === 0) return [];
  if (votes.every((vote) => vote === true)) return [drawn];

  return votes.every((vote) => vote === false) ? [reversed] : [];
};

/** Keeps going onto trails that start where this one ends. */
const extend = (chain: Chain, legs: Leg[]): Chain => {
  const end = chain.line.at(-1);
  if (!end || chain.meters >= ENOUGH_M || chain.ids.length >= MAX_TRAILS)
    return chain;
  const [next] = legs
    .filter(
      ({ id, line }) =>
        !chain.ids.includes(id) &&
        line[0] !== undefined &&
        distanceMeters(line[0], end) <= JOINS_M,
    )
    .sort((a, b) => metersOf(b.line) - metersOf(a.line));

  return next
    ? extend(
        {
          ids: [...chain.ids, next.id],
          line: [...chain.line, ...next.line],
          oneWay: chain.oneWay || next.oneWay,
          meters: chain.meters + metersOf(next.line),
        },
        legs,
      )
    : chain;
};

/** Routes for simulated trucks, longest first. No trail is in two of them. */
export const simulatedRoutes = (
  trails: Trail[],
  arrows: Arrow[],
): SimulatedRoute[] => {
  const legs = trails.flatMap((trail) => waysAlong(trail, arrows));

  return legs
    .map(({ id, line, oneWay }) =>
      extend({ ids: [id], line, oneWay, meters: metersOf(line) }, legs),
    )
    .sort((a, b) => b.meters - a.meters)
    .reduce<Chain[]>(
      (chosen, chain) =>
        chosen.some(({ ids }) => ids.some((id) => chain.ids.includes(id)))
          ? chosen
          : [...chosen, chain],
      [],
    )
    .slice(0, MAX_ROUTES)
    .map(({ line, oneWay }) => ({ line, oneWay }));
};
