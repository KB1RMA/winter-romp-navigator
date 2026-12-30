/**
 * Keeps the older map's warnings about short stretches that the current map has only as part of a longer trail.
 *
 * A longer trail takes the rating of the longer line it matches, which would hide them. So each stretch gets an entry
 * of its own, `partOf` that trail: on its line, and running the way it runs.
 */
import { nearest, project, samples, segments, toMeters } from './geometry.mjs';

/** The same reach the merge uses to tell that two lines are one trail. */
const REACH_M = 15;
/** Less than this is just where lines meet. */
const MIN_STRETCH_M = 10;
const MIN_SHARE = 0.5;
/** When two trails fit about as well, the one that already warns is the one meant. */
const SAME_FIT = 1.05;
/** A part this much longer or shorter than its stretch took a wrong turn, as on a loop. */
const LENGTHS = [0.6, 1.6];

const lengthOf = (line) =>
  segments(line).reduce(
    (sum, [[ax, ay], [bx, by]]) => sum + Math.hypot(bx - ax, by - ay),
    0,
  );

const [LON_M, LAT_M] = toMeters([1, 1]);
const toLngLat = ([x, y]) => [x / LON_M, y / LAT_M];

const distanceTo = (point, line) =>
  Math.min(
    ...segments(line).map((segment) => project(point, segment).distance),
  );

/** The part of `line` between the places closest to two points, in the order of the line. */
const slice = (line, ends) => {
  const [first, last] = ends
    .map((end) => {
      const { index, t } = nearest(end, line);
      const [from, to] = [line[index], line[index + 1]];

      return {
        at: index + t,
        point: [
          from[0] + (to[0] - from[0]) * t,
          from[1] + (to[1] - from[1]) * t,
        ],
      };
    })
    .toSorted((a, b) => a.at - b.at);

  return [
    first.point,
    ...line.filter((_, index) => index > first.at && index < last.at),
    last.point,
  ];
};

/** Splits points into stretches without a gap. */
const runsOf = (points) =>
  points.reduce(
    (runs, point) =>
      runs.length > 0 && point.index - runs.at(-1).at(-1).index <= 2
        ? [...runs.slice(0, -1), [...runs.at(-1), point]]
        : [...runs, [point]],
    [],
  );

/**
 * Shares a warned line out among the trails that run along it, closest first.
 * Ground no trail runs along any more is left out.
 */
const shareOut = (points, trails, least, hasWarning) => {
  const [best] = trails
    .map((trail) => {
      const near = points
        .map((point) => ({
          ...point,
          distance: distanceTo(point.place, trail.geometry.coordinates),
        }))
        .filter(({ distance }) => distance <= REACH_M);

      return {
        trail,
        near,
        fit:
          near.reduce((sum, { distance }) => sum + REACH_M - distance, 0) *
          (hasWarning(trail) ? SAME_FIT : 1),
      };
    })
    .toSorted((a, b) => b.fit - a.fit);
  if (!best || best.fit === 0) return [];
  const taken = new Set(best.near.map(({ index }) => index));

  return [
    ...runsOf(best.near)
      .map((run) => [run[0].place, run.at(-1).place].map(toLngLat))
      .map((ends) => ({ trail: best.trail, ends }))
      .filter(
        ({ trail, ends }) =>
          lengthOf(slice(trail.geometry.coordinates, ends)) >= least,
      ),
    ...shareOut(
      points.filter(({ index }) => !taken.has(index)),
      trails.filter((trail) => trail !== best.trail),
      least,
      hasWarning,
    ),
  ];
};

/** One-way trails whose direction comes from arrows may be drawn against them, so the part is turned to follow. */
const directionOf = ({ id, properties }, arrows) => {
  if (properties.direction !== 'one-way')
    return { direction: properties.direction, oneWay: false, turned: false };
  if (properties.oneWay)
    return { direction: 'one-way', oneWay: true, turned: false };
  const ways = new Set(
    arrows
      .filter(({ trailId }) => trailId === id)
      .map(({ forward }) => forward),
  );

  return ways.size === 1
    ? { direction: 'one-way', oneWay: true, turned: ways.has(false) }
    : { direction: 'disputed', oneWay: false, turned: false };
};

/**
 * @param {any[]} trails the merged trails on the current map, with their directions
 * @param {{ id: string, name: string, line: [number, number][], frozenOnly: boolean, difficulty: string | null, notes: string }[]} warned
 * @param {{ trailId: string, forward: boolean }[]} arrows
 */
export const warnedParts = (trails, warned, arrows = []) =>
  warned.flatMap(({ id, name, line, frozenOnly, difficulty, notes }) => {
    const points = [...samples(line), toMeters(line.at(-1))].map(
      (place, index) => ({ place, index }),
    );
    const least = Math.min(MIN_STRETCH_M, lengthOf(line) * MIN_SHARE);

    const hasWarning = ({ properties }) =>
      frozenOnly ? properties.frozenOnly : properties.difficulty === 'hard';

    return shareOut(points, trails, least, hasWarning)
      .filter(({ trail }) => !hasWarning(trail))
      .map(({ trail, ends }, index) => {
        const part = slice(trail.geometry.coordinates, ends);
        const size = lengthOf(part) / lengthOf(slice(line, ends));
        const isClear = size >= LENGTHS[0] && size <= LENGTHS[1];
        const { direction, oneWay, turned } = isClear
          ? directionOf(trail, arrows)
          : { direction: 'disputed', oneWay: false, turned: false };
        const partId = index === 0 ? id : `${id}-${index + 1}`;
        const coordinates = isClear ? part : slice(line, ends);

        return {
          type: 'Feature',
          id: partId,
          properties: {
            id: partId,
            name,
            notes,
            frozenOnly,
            difficulty,
            oneWay,
            direction,
            unconfirmed: false,
            partOf: trail.id,
          },
          geometry: {
            type: 'LineString',
            coordinates: turned ? coordinates.toReversed() : coordinates,
          },
        };
      });
  });
