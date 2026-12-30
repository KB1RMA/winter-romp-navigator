/**
 * Settles which way each trail on the current map runs, from a list kept beside it.
 *
 * Each entry has where the line starts and ends (`from`, `to`), and its `way`:
 *
 * - `drawn`: one-way, from start to end. Gaia draws its arrows the same way
 * - `reverse`: one-way, from end to start
 * - `two-way`: open both ways, so no arrow
 * - `unconfirmed`: not settled, so it is shown as unconfirmed and gets no arrow
 *
 * Every trail must be listed. A new one must never get a direction, or lose one, because nobody looked.
 * Ids depend on the order of the tracks, and a line can be redrawn, so the ends must still match too.
 */
import { toMeters } from './geometry.mjs';
import { parseNotes } from './trails.mjs';

const SETTINGS = {
  drawn: { oneWay: true },
  reverse: { oneWay: true },
  'two-way': { oneWay: false, direction: 'unmarked' },
  unconfirmed: { oneWay: false, direction: 'disputed' },
};
/** Lines are listed to about 10 cm. */
const SAME_PLACE_M = 1;

const round = (point) => point.map((value) => Number(value.toFixed(6)));
const isPoint = (value) =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

const isSame = (a, b) => {
  const [[ax, ay], [bx, by]] = [toMeters(a), toMeters(b)];

  return Math.hypot(ax - bx, ay - by) <= SAME_PLACE_M;
};

const problemWith = ({ id, properties, geometry: { coordinates } }, entry) => {
  if (!entry) return `${id} is not listed`;
  const { way, from, to } = entry;
  if (!Object.hasOwn(SETTINGS, way)) return `${id} has "${way}"`;
  if (parseNotes(properties.notes).reversed)
    return `${id} says "one-way reverse" in its notes, which the list replaces`;
  if (!isPoint(from) || !isPoint(to)) return `${id} needs "from" and "to"`;
  const [start, end] = [coordinates[0], coordinates.at(-1)];
  if (isSame(start, from) && isSame(end, to)) return null;

  return isSame(start, to) && isSame(end, from)
    ? `${id} is now drawn the other way`
    : `${id} is a different line than the one listed`;
};

export const settleDirections = (trails, directions) => {
  const listed = (id) =>
    Object.hasOwn(directions, id) ? directions[id] : undefined;
  const ids = new Set(trails.features.map(({ id }) => id));
  const problems = [
    ...trails.features.map((trail) => problemWith(trail, listed(trail.id))),
    ...Object.keys(directions)
      .filter((id) => !ids.has(id))
      .map((id) => `${id} is not on the map`),
  ].filter(Boolean);
  if (problems.length > 0)
    throw new Error(`Trail directions: ${problems.join(', ')}`);

  return {
    ...trails,
    features: trails.features.map((trail) => {
      const { way } = listed(trail.id);
      const { coordinates } = trail.geometry;

      return {
        ...trail,
        properties: { ...trail.properties, ...SETTINGS[way] },
        geometry: {
          ...trail.geometry,
          coordinates:
            way === 'reverse' ? coordinates.toReversed() : coordinates,
        },
      };
    }),
  };
};

/** A list to start a new map from, with nothing settled yet. */
export const blankDirections = (trails) =>
  Object.fromEntries(
    trails.features.map(({ id, geometry: { coordinates } }) => [
      id,
      {
        way: 'unconfirmed',
        from: round(coordinates[0]),
        to: round(coordinates.at(-1)),
      },
    ]),
  );
