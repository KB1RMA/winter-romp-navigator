/**
 * Compares each year's map with the year before it.
 *
 * Lines are compared by where they run, not by name, because names get reused and corrected.
 */
import { coverage, overlap } from './geometry.mjs';

/** Below this share of last year's lines, a trail counts as new; above `SAME`, as unchanged. */
const NEW = 0.4;
const SAME = 0.85;

/** Each year's map was edited from the last one, so unchanged lines match closely. */
const TOLERANCE_M = 8;

const lineOf = ({ geometry }) => geometry.coordinates;
const normalize = (name) =>
  name
    .toLowerCase()
    .replaceAll('&', 'and')
    .replace(/[^a-z0-9]/g, '');

const shares = (trail, other) => [
  overlap(lineOf(trail), lineOf(other), TOLERANCE_M),
  overlap(lineOf(other), lineOf(trail), TOLERANCE_M),
];

const compare = (trail, previous) => {
  const covered = coverage(lineOf(trail), previous.map(lineOf), TOLERANCE_M);
  if (covered < NEW) return { change: 'new', was: null };
  const name = normalize(trail.properties.name);
  const known = previous.some(
    ({ properties }) => normalize(properties.name) === name,
  );
  // Joins an older trail for part of the way.
  if (covered < SAME) return { change: known ? 'rerouted' : 'new', was: null };
  const matches = previous
    .map((other) => ({ other, shared: shares(trail, other) }))
    .filter(({ shared: [ofTrail] }) => ofTrail >= SAME);
  if (matches.some(({ other }) => normalize(other.properties.name) === name))
    return { change: 'same', was: null };
  const [match] = matches.sort((a, b) => b.shared[1] - a.shared[1]);
  // Pieced together from several older trails.
  if (!match) return { change: 'rerouted', was: null };

  return {
    // A short stretch of a longer trail that got a name of its own.
    change: match.shared[1] >= SAME ? 'renamed' : 'split',
    was: match.other.properties.name,
  };
};

const describe = (year, trail, index, { change, was }) => {
  const id = `${year}-${index}${change === 'dropped' ? '-dropped' : ''}`;
  const { name, notes = '' } = trail.properties;

  return {
    type: 'Feature',
    id,
    properties: { id, name, notes, change, was },
    geometry: trail.geometry,
  };
};

/** The latest of these years whose map had this trail, or null. */
export const lastSeen = (trail, maps) =>
  maps
    .filter(
      ({ trails }) =>
        coverage(lineOf(trail), trails.map(lineOf), TOLERANCE_M) >= SAME,
    )
    .at(-1)?.year ?? null;

/** Takes `[{ year, trails }]`, oldest first. */
export const trailHistory = (maps) =>
  maps.map(({ year, trails }, index) => {
    const previous = maps[index - 1]?.trails ?? null;
    const dropped = (previous ?? []).filter(
      (trail) => coverage(lineOf(trail), trails.map(lineOf), TOLERANCE_M) < NEW,
    );

    return {
      year,
      comparedTo: maps[index - 1]?.year ?? null,
      trails: {
        type: 'FeatureCollection',
        features: [
          ...trails.map((trail, position) =>
            describe(
              year,
              trail,
              position,
              previous
                ? compare(trail, previous)
                : { change: 'same', was: null },
            ),
          ),
          ...dropped.map((trail, position) =>
            describe(year, trail, position, { change: 'dropped', was: null }),
          ),
        ],
      },
    };
  });
