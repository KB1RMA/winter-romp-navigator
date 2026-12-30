/**
 * Combines the current GPX with an older, better-annotated map.
 *
 * The GPX decides where trails run and what they are called. The older map adds difficulty, warnings and one-way arrows
 * where its lines agree with the GPX. Recorded drives overrule arrows they contradict. Anything only the older map has is kept, marked `unconfirmed`.
 * A short stretch it warns about keeps its own entry when the GPX has it only as part of a longer trail: see warnings.mjs.
 */
import {
  coverage,
  nearest,
  overlap,
  project,
  segments,
  toMeters,
} from './geometry.mjs';
import { warnedParts } from './warnings.mjs';

const MIN_OVERLAP = 0.6;
const MAX_ARROW_OFFSET_M = 25;
const DRIVE_MATCH_M = 12;
const MIN_DRIVE_STEP_M = 8;
/** Driving this far against the arrows is no GPS error. Clipping the end of a trail comes to 16 m at most. */
const DRIVEN_AGAINST_M = 30;
const DRIVE_SAMPLE_M = 2;
/** Another trail this much closer or less could be the one that was driven. */
const CLEARLY_CLOSER_M = 4;

const DIFFICULTY_BY_COLOR = {
  '#0F9D58': 'easy',
  '#0288D1': 'moderate',
  '#FF5252': 'hard',
};
const FROZEN_ONLY_COLOR = '#B2EBF2';

const joinNotes = (...notes) => [...new Set(notes.filter(Boolean))].join(' ');

const annotationsOf = ({ color, notes }) => ({
  difficulty: DIFFICULTY_BY_COLOR[color] ?? null,
  frozenOnly: color === FROZEN_ONLY_COLOR,
  notes,
});

const angleBetween = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** Puts an arrow on its trail, turned to follow the trail in the marked direction. */
const snapArrow = ({ geometry, properties }, trails) => {
  const matches = trails
    .map((trail) => ({
      trail,
      ...nearest(geometry.coordinates, trail.geometry.coordinates),
    }))
    .filter(({ distance }) => distance <= MAX_ARROW_OFFSET_M)
    .map((match) => {
      const forward = angleBetween(match.bearing, properties.bearing) <= 90;
      const bearing = forward ? match.bearing : match.bearing + 180;

      return {
        ...match,
        forward,
        bearing,
        turn: angleBetween(bearing, properties.bearing),
      };
    })
    // Near a junction, prefer the trail that runs the way the arrow points.
    .sort((a, b) => a.distance + a.turn / 5 - (b.distance + b.turn / 5));
  const [match] = matches;
  if (!match) return null;
  const { trail, index, t, bearing, forward } = match;
  const [from, to] = [
    trail.geometry.coordinates[index],
    trail.geometry.coordinates[index + 1],
  ];

  return {
    trailId: trail.id,
    forward,
    bearing: Math.round((bearing + 360) % 360),
    coordinates: [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
    ],
  };
};

const directionOf = (arrows) => {
  if (arrows.length === 0) return 'unmarked';

  return new Set(arrows.map(({ forward }) => forward)).size === 1
    ? 'one-way'
    : 'mixed';
};

/** True when someone has driven past this arrow against it. */
const wasDrivenAgainst = ({ coordinates, bearing }, drives) =>
  drives
    .flatMap(({ geometry }) => segments(geometry.coordinates))
    .some((segment) => {
      const pass = project(toMeters(coordinates), segment);
      const [[ax, ay], [bx, by]] = segment;

      return (
        pass.distance <= DRIVE_MATCH_M &&
        // GPS jitter while parked points every which way.
        Math.hypot(bx - ax, by - ay) >= MIN_DRIVE_STEP_M &&
        angleBetween(pass.bearing, bearing) > 130
      );
    });

/** The most any one drive ran along this trail against its arrows, in meters. */
const metersDrivenAgainst = (trail, forward, trails, drives) => {
  const own = segments(trail.geometry.coordinates);
  const others = trails
    .filter((other) => other !== trail)
    .flatMap(({ geometry }) => segments(geometry.coordinates));
  const closest = (point, lines) =>
    lines
      .map((line) => project(point, line))
      .reduce((best, next) => (next.distance < best.distance ? next : best), {
        distance: Infinity,
      });

  return Math.max(
    0,
    ...drives.map(({ geometry }) =>
      segments(geometry.coordinates).reduce((sum, [[ax, ay], [bx, by]]) => {
        const length = Math.hypot(bx - ax, by - ay);
        const count = Math.ceil(length / DRIVE_SAMPLE_M);
        const course = (Math.atan2(bx - ax, by - ay) * 180) / Math.PI;
        const against = Array.from({ length: count }, (_, index) => [
          ax + ((bx - ax) * index) / count,
          ay + ((by - ay) * index) / count,
        ]).filter((point) => {
          const { distance, bearing } = closest(point, own);

          return (
            distance <= DRIVE_MATCH_M &&
            angleBetween(course, forward ? bearing : bearing + 180) > 140 &&
            closest(point, others).distance >= distance + CLEARLY_CLOSER_M
          );
        });

        return sum + (length * against.length) / Math.max(1, count);
      }, 0),
    ),
  );
};

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const mergeMaps = (current, older, drives = { features: [] }) => {
  const olderLines = older.features.filter(
    ({ geometry }) => geometry.type === 'LineString',
  );
  const olderPoints = older.features.filter(
    ({ geometry }) => geometry.type === 'Point',
  );

  const confirmed = current.trails.features.map((trail) => {
    const line = trail.geometry.coordinates;
    const [best] = olderLines
      .map((candidate) => ({
        candidate,
        covered: overlap(line, candidate.geometry.coordinates),
        covers: overlap(candidate.geometry.coordinates, line),
      }))
      .filter(({ covered }) => covered >= MIN_OVERLAP)
      .sort((a, b) => b.covered + b.covers - (a.covered + a.covers));
    const extra = best
      ? annotationsOf(best.candidate.properties)
      : { difficulty: null, frozenOnly: false, notes: '' };
    const { difficulty, notes } = trail.properties;

    return {
      ...trail,
      properties: {
        ...trail.properties,
        // Notes typed into the current map win over the older one.
        difficulty: difficulty ?? extra.difficulty,
        frozenOnly: extra.frozenOnly,
        notes: joinNotes(notes, extra.notes),
        unconfirmed: false,
      },
    };
  });

  const onlyOlder = olderLines
    .filter(
      ({ geometry }) =>
        coverage(
          geometry.coordinates,
          current.trails.features.map((trail) => trail.geometry.coordinates),
        ) <
        1 - MIN_OVERLAP,
    )
    .map(({ geometry, properties }, index) => {
      const id = `older-${slug(properties.name)}-${index + 1}`;

      return {
        type: 'Feature',
        id,
        properties: {
          id,
          name: properties.name,
          oneWay: false,
          ...annotationsOf(properties),
          unconfirmed: true,
        },
        geometry,
      };
    });

  const trails = [...confirmed, ...onlyOlder];
  const markers = olderPoints.filter(
    ({ properties }) => typeof properties.bearing === 'number',
  );
  const snapped = markers.map((marker) => snapArrow(marker, trails));
  const placed = snapped.filter(Boolean);
  const directions = new Map(
    trails.map(({ id, properties }) => {
      const own = placed.filter(({ trailId }) => trailId === id);
      const direction = directionOf(own);
      const disputed =
        direction === 'one-way' &&
        (own.some((arrow) => wasDrivenAgainst(arrow, drives.features)) ||
          metersDrivenAgainst(
            trails.find((trail) => trail.id === id),
            own[0].forward,
            trails,
            drives.features,
          ) >= DRIVEN_AGAINST_M);

      return [
        id,
        // The current map settles it, with its notes or its list of directions.
        properties.oneWay
          ? 'one-way'
          : (properties.direction ?? (disputed ? 'disputed' : direction)),
      ];
    }),
  );
  // A wrong arrow can put two trucks nose to nose, so disputed ones are not drawn.
  const arrows = placed.filter(
    ({ trailId }) => directions.get(trailId) !== 'disputed',
  );

  const directed = trails.map((trail) => ({
    ...trail,
    properties: { ...trail.properties, direction: directions.get(trail.id) },
  }));
  const warned = olderLines
    .map(({ geometry, properties }, index) => ({
      id: `part-${slug(properties.name)}-${index + 1}`,
      name: properties.name,
      line: geometry.coordinates,
      ...annotationsOf(properties),
    }))
    .filter(
      ({ frozenOnly, difficulty }) => frozenOnly || difficulty === 'hard',
    );
  // After the arrows are placed, so that a part never takes an arrow from the trail it is on.
  const parts = warnedParts(
    directed.filter(({ properties }) => !properties.unconfirmed),
    warned,
    arrows,
  );

  return {
    trails: {
      type: 'FeatureCollection',
      features: [...directed, ...parts],
    },
    places: {
      type: 'FeatureCollection',
      features: [
        ...current.places.features.map((place) => ({
          ...place,
          properties: { ...place.properties, unconfirmed: false },
        })),
        ...olderPoints
          .filter(({ properties }) => properties.name)
          .map(({ geometry, properties }) => {
            const id = `older-${slug(properties.name)}`;

            return {
              type: 'Feature',
              id,
              properties: { id, ...properties, unconfirmed: true },
              geometry,
            };
          }),
      ],
    },
    arrows: {
      type: 'FeatureCollection',
      features: arrows
        // Where the current map settles the direction, the older map's arrows have no say.
        .filter(({ trailId }) => {
          const { oneWay, direction } = trails.find(
            ({ id }) => id === trailId,
          ).properties;

          return !oneWay && !direction;
        })
        .map(({ trailId, bearing, coordinates }) => ({
          type: 'Feature',
          properties: { trailId, bearing },
          geometry: { type: 'Point', coordinates },
        })),
    },
    unplacedArrows: markers
      .filter((_, index) => !snapped[index])
      .map(({ geometry }) => geometry.coordinates),
  };
};
