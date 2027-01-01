/**
 * Leaves out trails that were taken off the current map on purpose.
 *
 * A trail that only the 2021 map has is normally kept, marked `unconfirmed`. Each entry in the list names one that
 * must not come back, with where its line starts and ends (`name`, `from`, `to`): names repeat, such as for swamps.
 * An entry that matches no such trail stops the build, so that a wrong one never goes unnoticed.
 */
import { toMeters } from './geometry.mjs';

/** The 2021 map is listed to about a meter. */
const SAME_PLACE_M = 2;

const isSame = (a, b) => {
  const [[ax, ay], [bx, by]] = [toMeters(a), toMeters(b)];

  return Math.hypot(ax - bx, ay - by) <= SAME_PLACE_M;
};

const matches = ({ properties, geometry: { coordinates } }, entry) =>
  properties.unconfirmed &&
  properties.name === entry.name &&
  isSame(coordinates[0], entry.from) &&
  isSame(coordinates.at(-1), entry.to);

/** Takes a merged map, so that the ids of the other trails stay as they are. */
export const withoutRemoved = (map, removed) => {
  const unmatched = removed.filter(
    (entry) => !map.trails.features.some((trail) => matches(trail, entry)),
  );
  if (unmatched.length > 0)
    throw new Error(
      `Removed trails: ${unmatched.map(({ name }) => name).join(', ')} is not a trail that only the older map has`,
    );
  const gone = new Set(
    map.trails.features
      .filter((trail) => removed.some((entry) => matches(trail, entry)))
      .map(({ id }) => id),
  );

  return {
    ...map,
    trails: {
      ...map.trails,
      features: map.trails.features.filter(({ id }) => !gone.has(id)),
    },
    arrows: {
      ...map.arrows,
      features: map.arrows.features.filter(
        ({ properties }) => !gone.has(properties.trailId),
      ),
    },
  };
};
