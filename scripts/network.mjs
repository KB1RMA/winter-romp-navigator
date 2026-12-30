/**
 * Works out how the trails connect, for the driving view: where they meet, which ways lead out of each junction, and
 * how steep they are.
 *
 * Many names share the same ground, such as a hill on a longer trail. Ways out that run together count as one.
 */
import { END_GAP_M } from './connect.mjs';
import { toMeters } from './geometry.mjs';

/** Lines this close run on the same ground. */
const TOUCH_M = 8;
const SAMPLE_M = 3;
/** A stretch shared for longer than this has a junction at each end. */
const SHARED_M = 40;
const JUNCTION_M = 20;
/** How far out to look to tell which way a trail leaves. */
const PROBE_M = 30;
/** Shorter than this, what is left of a trail past a junction is just its drawn end. */
const STUB_M = 15;
const PROFILE_STEP_M = 10;
const FEET = 3.28084;

const gap = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
const range = (count) => Array.from({ length: count }, (_, index) => index);
const average = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** A trail in meters, with how far along it each point is. */
const measure = (line) => {
  const points = line.map(toMeters);
  const along = points.reduce(
    (sums, point, index) => [
      ...sums,
      index === 0 ? 0 : sums[index - 1] + gap(points[index - 1], point),
    ],
    [],
  );

  return { line, points, along, length: along.at(-1) };
};

/** The point this far along, from any list of values that lines up with `along`. */
const pick = ({ along }, values, at) => {
  const found = along.findIndex((distance) => distance >= at);
  const next = found === -1 ? along.length - 1 : Math.max(1, found);
  const span = along[next] - along[next - 1];
  const share =
    span === 0 ? 0 : Math.max(0, Math.min(1, (at - along[next - 1]) / span));
  const [from, to] = [values[next - 1], values[next]];

  return [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
  ];
};

const pointAt = (track, at) => pick(track, track.points, at);

const locate = (point, { points, along }) =>
  points.slice(1).reduce(
    (best, [bx, by], index) => {
      const [ax, ay] = points[index];
      const [dx, dy] = [bx - ax, by - ay];
      const squared = dx * dx + dy * dy;
      const t =
        squared === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((point[0] - ax) * dx + (point[1] - ay) * dy) / squared,
              ),
            );
      const distance = gap(point, [ax + t * dx, ay + t * dy]);

      return distance < best.distance
        ? { distance, at: along[index] + t * Math.sqrt(squared) }
        : best;
    },
    { distance: Infinity, at: 0 },
  );

/** Where two lines cross, as how far along each. */
const intersections = (a, b) =>
  a.points.slice(1).flatMap((a2, i) =>
    b.points.slice(1).flatMap((b2, j) => {
      const [a1, b1] = [a.points[i], b.points[j]];
      const [rx, ry] = [a2[0] - a1[0], a2[1] - a1[1]];
      const [sx, sy] = [b2[0] - b1[0], b2[1] - b1[1]];
      const cross = rx * sy - ry * sx;
      if (cross === 0) return [];
      const [qx, qy] = [b1[0] - a1[0], b1[1] - a1[1]];
      const t = (qx * sy - qy * sx) / cross;
      const u = (qx * ry - qy * rx) / cross;

      return t >= 0 && t <= 1 && u >= 0 && u <= 1
        ? [
            {
              at: a.along[i] + t * Math.hypot(rx, ry),
              otherAt: b.along[j] + u * Math.hypot(sx, sy),
            },
          ]
        : [];
    }),
  );

const samplesOf = ({ length }) => [
  ...range(Math.ceil(length / SAMPLE_M)).map((index) => index * SAMPLE_M),
  length,
];

/** Splits what is in order into runs, starting a new one wherever `breaks` says so. */
const runsOf = (items, breaks) =>
  items.reduce(
    (runs, item) =>
      runs.length > 0 && !breaks(runs.at(-1).at(-1), item)
        ? [...runs.slice(0, -1), [...runs.at(-1), item]]
        : [...runs, [item]],
    [],
  );

/** Where trail `a` meets trail `b`: at a crossing, at a drawn end, or at each end of a stretch they share. */
const contacts = (a, b) => {
  const near = samplesOf(a)
    .map((at) => ({ at, ...renameAt(locate(pointAt(a, at), b)) }))
    .filter(({ distance }) => distance <= TOUCH_M);
  const runs = runsOf(near, (last, next) => next.at - last.at > SHARED_M);
  const isShared = (run) => run.at(-1).at - run[0].at > SHARED_M;
  const together = runs.flatMap((run) =>
    isShared(run)
      ? [run[0], run.at(-1)]
      : [
          run.reduce((best, next) =>
            next.distance < best.distance ? next : best,
          ),
        ],
  );
  const ends = [0, a.length]
    .map((at) => ({ at, ...renameAt(locate(pointAt(a, at), b)) }))
    .filter(({ distance }) => distance <= END_GAP_M);

  // Lines on the same ground weave across each other, or share points, without a junction there.
  const crossings = intersections(a, b).filter(
    ({ at }) =>
      !runs.some(
        (run) => isShared(run) && at > run[0].at && at < run.at(-1).at,
      ),
  );

  return [...together, ...ends, ...crossings].map(({ at, otherAt }) => ({
    at,
    otherAt,
  }));
};

const renameAt = ({ at, distance }) => ({ otherAt: at, distance });

/** Groups meetings that lie within `reach` of any other in the group. */
const cluster = (meetings, reach) =>
  meetings.reduce((groups, item) => {
    const touching = groups.filter((group) =>
      group.some((other) =>
        other.some(({ point }) =>
          item.some((mine) => gap(point, mine.point) <= reach),
        ),
      ),
    );

    return [
      ...groups.filter((group) => !touching.includes(group)),
      [...touching.flat(), item],
    ];
  }, []);

const bearingBetween = ([ax, ay], [bx, by]) =>
  ((Math.atan2(bx - ax, by - ay) * 180) / Math.PI + 360) % 360;

const wayOut = (track, id, at, forward) => {
  const left = forward ? track.length - at : at;
  if (left < STUB_M) return [];
  const reach = Math.min(PROBE_M, left);

  return [
    {
      trailId: id,
      forward,
      at,
      probe: pointAt(track, forward ? at + reach : at - reach),
      track,
    },
  ];
};

const waysOut = ({ id, track, at }) => [
  ...wayOut(track, id, at, true),
  ...wayOut(track, id, at, false),
];

/** Where in these groups a way out belongs, or -1. */
const groupOf = (groups, exit) =>
  groups.findIndex((group) =>
    group.some(
      (other) =>
        Math.min(
          gap(other.probe, exit.probe),
          locate(exit.probe, other.track).distance + aheadPenalty(other, exit),
          locate(other.probe, exit.track).distance + aheadPenalty(exit, other),
        ) <= TOUCH_M,
    ),
  );

const addTo = (groups, index, exit) =>
  groups.map((group, position) =>
    position === index ? [...group, exit] : group,
  );

/**
 * Ways out that run on the same ground are one way out, under several names.
 * A part of a trail only adds its name to a way out that is there without it.
 */
const mergeExits = (exits, partExits, center) =>
  exits
    .reduce((groups, exit) => {
      const index = groupOf(groups, exit);

      return index === -1 ? [...groups, [exit]] : addTo(groups, index, exit);
    }, [])
    .map((group, index, groups) => ({
      group,
      parts: partExits.filter((exit) => groupOf(groups, exit) === index),
    }))
    .map(({ group, parts }) => ({
      bearing: Math.round(
        bearingBetween(
          center,
          group.reduce((far, next) =>
            gap(center, next.probe) > gap(center, far.probe) ? next : far,
          ).probe,
        ),
      ),
      trails: [...group, ...parts].map(({ trailId, forward, at }) => ({
        trailId,
        forward,
        at: Math.round(at),
      })),
    }));

/** Infinity when `exit` is beside the part of `other` that leads the opposite way. */
const aheadPenalty = (other, exit) => {
  const { at } = locate(exit.probe, other.track);

  return (other.forward ? at > other.at : at < other.at) ? 0 : Infinity;
};

/** The parts that pass a junction. They never make one, or move one: their ends are nowhere special. */
const partsAt = (parts, center) =>
  parts
    .map(({ id, track }) => ({ id, track, ...locate(center, track) }))
    .filter(({ distance }) => distance <= JUNCTION_M);

const junctionsOf = (tracks, parts) => {
  const meetings = tracks.flatMap((a, i) =>
    tracks.flatMap((b, j) =>
      i === j
        ? []
        : contacts(a.track, b.track).map(({ at, otherAt }) => [
            { id: a.id, track: a.track, at, point: pointAt(a.track, at) },
            {
              id: b.id,
              track: b.track,
              at: otherAt,
              point: pointAt(b.track, otherAt),
            },
          ]),
    ),
  );

  return cluster(meetings, JUNCTION_M)
    .map((group) => group.flat())
    .map((group) => {
      const center = [
        average(group.map(({ point }) => point[0])),
        average(group.map(({ point }) => point[1])),
      ];
      // A loop can come back to the same junction, so a trail may visit it twice.
      const visits = [...new Set(group.map(({ id }) => id))].flatMap((id) => {
        const own = group.filter((meeting) => meeting.id === id);
        const { track } = own[0];

        return runsOf(
          own.map(({ at }) => at).toSorted((a, b) => a - b),
          (last, next) => next - last > SHARED_M,
        ).map((run) => ({ id, track, at: average(run) }));
      });

      const passing = partsAt(parts, center);

      return {
        center,
        visits: [...visits, ...passing],
        exits: mergeExits(
          visits.flatMap(waysOut),
          passing.flatMap(waysOut),
          center,
        ),
      };
    })
    .filter(({ exits }) => exits.length > 1);
};

/** Feet above sea level at every step, smoothed because the drawn line wanders off the trail bed. */
const profileOf = (track, elevationAt) => {
  const count = Math.floor(track.length / PROFILE_STEP_M) + 1;
  const raw = range(count).map((index) =>
    elevationAt(pick(track, track.line, index * PROFILE_STEP_M)),
  );
  if (raw.includes(null)) return null;

  return raw.map(
    (_, index) =>
      Math.round(
        average(raw.slice(Math.max(0, index - 1), index + 2)) * FEET * 10,
      ) / 10,
  );
};

const angleBetween = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** Drawn out and back over the same ground, so both ways along the line are the same drive. */
const doublesBack = (track) =>
  samplesOf(track).some((at, index, all) =>
    all
      .slice(index)
      .some(
        (later) =>
          later - at > 2 * SHARED_M &&
          later - at < track.length - SHARED_M &&
          gap(pointAt(track, at), pointAt(track, later)) <= TOUCH_M,
      ),
  );

/**
 * The direction of a one-way trail: along its line (`forward`), or against it.
 *
 * Null unless the source is settled. Never guess: a wrong answer can put two trucks nose to nose.
 */
const oneWayOf = ({ id, properties }, track, arrows) => {
  if (properties.direction !== 'one-way' || properties.unconfirmed) return null;
  if (doublesBack(track)) return null;
  if (properties.oneWay) return 'forward';
  const ways = arrows
    .filter((arrow) => arrow.properties.trailId === id)
    .map(({ geometry, properties: { bearing } }) => {
      const { at } = locate(toMeters(geometry.coordinates), track);
      const along = bearingBetween(
        pointAt(track, Math.max(0, at - 2)),
        pointAt(track, Math.min(track.length, at + 2)),
      );

      return angleBetween(along, bearing) < 90 ? 'forward' : 'backward';
    });

  return new Set(ways).size === 1 ? ways[0] : null;
};

/**
 * @param {{ trails: { features: any[] }, arrows: { features: any[] } }} map
 * @param {(point: [number, number]) => number | null} elevationAt
 */
export const buildNetwork = ({ trails, arrows }, elevationAt = () => null) => {
  const tracks = trails.features.map(({ id, properties, geometry }) => ({
    id,
    partOf: properties.partOf,
    track: measure(geometry.coordinates),
  }));

  return {
    trails: trails.features.map((trail, index) => {
      const { track } = tracks[index];
      const { name, notes, direction, frozenOnly, unconfirmed, difficulty } =
        trail.properties;

      return {
        id: trail.id,
        name,
        notes,
        direction,
        oneWay: oneWayOf(trail, track, arrows.features),
        frozenOnly,
        unconfirmed,
        difficulty,
        line: track.line,
        length: Math.round(track.length),
        profile: profileOf(track, elevationAt),
      };
    }),
    profileStep: PROFILE_STEP_M,
    junctions: junctionsOf(
      tracks.filter(({ partOf }) => !partOf),
      tracks.filter(({ partOf }) => partOf),
    ).map(({ center, visits, exits }, index) => ({
      id: `j${index + 1}`,
      coordinates: toLngLat(center),
      visits: visits.map(({ id, at }) => ({
        trailId: id,
        at: Math.round(at),
      })),
      exits,
    })),
  };
};

const [LON_M, LAT_M] = toMeters([1, 1]);
const toLngLat = ([x, y]) => [
  Number((x / LON_M).toFixed(6)),
  Number((y / LAT_M).toFixed(6)),
];
