/**
 * Settles which way each trail on the current map runs, from a list kept beside it.
 *
 * - `drawn`: one-way, in the order of the line's points. Gaia draws its arrows the same way
 * - `reverse`: one-way, against that order
 * - `two-way`: open both ways, so no arrow
 * - `unconfirmed`: not settled, so it is shown as unconfirmed and gets no arrow
 *
 * Every trail must be listed. A new one must never get a direction, or lose one, because nobody looked.
 */
const SETTINGS = {
  drawn: { oneWay: true },
  reverse: { oneWay: true },
  'two-way': { oneWay: false, direction: 'unmarked' },
  unconfirmed: { oneWay: false, direction: 'disputed' },
};

export const settleDirections = (trails, directions) => {
  const ids = trails.features.map(({ id }) => id);
  const problems = [
    ...ids
      .filter((id) => !Object.hasOwn(directions, id))
      .map((id) => `${id} is not listed`),
    ...Object.keys(directions)
      .filter((id) => !ids.includes(id))
      .map((id) => `${id} is not on the map`),
    ...Object.entries(directions)
      .filter(([, way]) => !Object.hasOwn(SETTINGS, way))
      .map(([id, way]) => `${id} has "${way}"`),
  ];
  if (problems.length > 0)
    throw new Error(`Trail directions: ${problems.join(', ')}`);

  return {
    ...trails,
    features: trails.features.map((trail) => ({
      ...trail,
      properties: { ...trail.properties, ...SETTINGS[directions[trail.id]] },
      geometry:
        directions[trail.id] === 'reverse'
          ? {
              ...trail.geometry,
              coordinates: trail.geometry.coordinates.toReversed(),
            }
          : trail.geometry,
    })),
  };
};
