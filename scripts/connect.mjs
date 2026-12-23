/**
 * Tidies the current map's lines so they hold up when zoomed in.
 *
 * Trails were drawn by hand with few points, so roads cut their corners and trails stop short of the ones they join.
 * Names, notes and the way each line runs never change here.
 */
import { nearest, toMeters } from './geometry.mjs';

/** Past this, an end is left alone. The same reach the driving view uses to tell that trails meet. */
export const END_GAP_M = 25;
/** Ends this close together are one meeting place. */
const SAME_PLACE_M = 8;
/** Ends that already meet each other reach less far for a third trail. */
const SHARED_REACH_M = 12;
/** Closer than this, trails already meet. */
const TOUCHING_M = 0.5;
/** An end this close to a trail belongs on it, whatever else is around. */
const ON_TRAIL_M = 2;
/** A shorter gap moves the end. A longer one adds a point, so the drawn line keeps its shape. */
const MOVE_M = 10;
/** Join at a point the line already has when one is this close. */
const REUSE_M = 1;

const gap = (a, b) => {
  const [[ax, ay], [bx, by]] = [toMeters(a), toMeters(b)];

  return Math.hypot(ax - bx, ay - by);
};

const lengthOf = (line) =>
  line.slice(1).reduce((sum, point, index) => sum + gap(line[index], point), 0);
/** To about a centimeter. */
const round = (point) => point.map((value) => Number(value.toFixed(7)));

/** The closest place on a line, and the line with a point there. */
const meet = (point, line) => {
  const { index, t, distance } = nearest(point, line);
  const [from, to] = [line[index], line[index + 1]];
  const place = round([
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
  ]);
  const known = [from, to].find((corner) => gap(corner, place) <= REUSE_M);

  return known
    ? { distance, place: known, line }
    : { distance, place, line: line.toSpliced(index + 1, 0, place) };
};

/** Replaces the part of a line that a traced line covers. */
export const retrace = (line, traced) => {
  const [first, last] = [traced[0], traced.at(-1)].map((point) => {
    const { index, t } = nearest(point, line);

    return index + t;
  });
  const [from, to, path] =
    first <= last ? [first, last, traced] : [last, first, traced.toReversed()];

  return [
    ...line.filter((_, index) => index < from),
    ...path,
    ...line.filter((_, index) => index > to),
  ];
};

const endOf = (lines, { id, side }) => lines.get(id).at(side);

/** Ends a line at `place`, given the line turned so that end comes first. Never drops a point in `joints`. */
const startAt = (line, place, joints) => {
  const distance = gap(line[0], place);
  if (distance === 0) return line;
  if (distance > MOVE_M || distance >= lengthOf(line) / 4)
    return [place, ...line];
  // Points as close to the old end as that would bend the line back on itself.
  const next = line.findIndex(
    (point, index) =>
      index > 0 &&
      (gap(line[0], point) > distance ||
        joints.some((joint) => gap(joint, point) === 0)),
  );

  return [place, ...line.slice(next)];
};

const moveEnd = (lines, { id, side }, place) => {
  const line = lines.get(id);
  // Where other trails already end on this one.
  const joints = [...lines]
    .filter(([other]) => other !== id)
    .flatMap(([, other]) => [other.at(0), other.at(-1)]);

  return side === 0
    ? startAt(line, place, joints)
    : startAt(line.toReversed(), place, joints).toReversed();
};

/** Whether either line ends on the other this close to a point. Meeting at their far ends does not count. */
const meetNear = (a, b, point, reach) =>
  [
    [a, b],
    [b, a],
  ].some(([one, other]) =>
    [one.at(0), one.at(-1)].some(
      (end) =>
        gap(end, point) <= reach && nearest(end, other).distance <= TOUCHING_M,
    ),
  );

/** The closest trail outside the group that the group does not already meet here. */
const targetOf = (group, lines) => {
  const alone = group.length === 1;
  const candidates = [...lines]
    .filter(([id]) => !group.some((end) => end.id === id))
    .flatMap(([id, line]) =>
      group.map((end) => ({ id, end, ...meet(endOf(lines, end), line) })),
    )
    .filter(({ distance }) => distance <= END_GAP_M)
    .toSorted((a, b) => a.distance - b.distance);
  if (alone && candidates[0]?.distance <= ON_TRAIL_M) return candidates[0];
  const apart = candidates.filter(
    ({ id, end }) =>
      !group.some((member) =>
        meetNear(
          lines.get(member.id),
          lines.get(id),
          endOf(lines, end),
          alone ? END_GAP_M : SHARED_REACH_M,
        ),
      ),
  );
  const reach =
    alone && apart.length === candidates.length ? END_GAP_M : SHARED_REACH_M;

  return apart.find(({ distance }) => distance <= reach);
};

/** Groups ends that all lie close to one another, closest first. A trail's own two ends never share a group. */
const groupEnds = (ends, lines) =>
  ends
    .flatMap((a, index) =>
      ends.slice(index + 1).map((b) => ({
        a,
        b,
        distance: gap(endOf(lines, a), endOf(lines, b)),
      })),
    )
    .filter(({ distance }) => distance <= SAME_PLACE_M)
    .toSorted((one, two) => one.distance - two.distance)
    .reduce(
      (groups, { a, b }) => {
        const [mine, other] = [a, b].map((end) =>
          groups.find((group) => group.includes(end)),
        );
        const fits =
          mine !== other &&
          mine.every((one) =>
            other.every(
              (two) =>
                one.id !== two.id &&
                gap(endOf(lines, one), endOf(lines, two)) <= SAME_PLACE_M,
            ),
          );

        return fits
          ? [
              ...groups.filter((group) => group !== mine && group !== other),
              [...mine, ...other],
            ]
          : groups;
      },
      ends.map((end) => [end]),
    );

const join = (lines, group) => {
  const target = targetOf(group, lines);
  if (!target && group.length === 1) return lines;
  const place = target?.place ?? endOf(lines, group[0]);

  return new Map([
    ...lines,
    ...(target ? [[target.id, target.line]] : []),
    ...group.map(({ id, side }) => [id, moveEnd(lines, { id, side }, place)]),
  ]);
};

const gapOf = (group, lines) => targetOf(group, lines)?.distance ?? Infinity;

/** Joins every trail end to the trail it stops just short of, or just past. */
export const connectLines = (lines) => {
  const ends = [...lines.keys()].flatMap((id) => [
    { id, side: 0 },
    { id, side: -1 },
  ]);
  const isTouching = (end) => gapOf([end], lines) <= TOUCHING_M;
  const groups = [
    ...ends.filter(isTouching).map((end) => [end]),
    ...groupEnds(
      ends.filter((end) => !isTouching(end)),
      lines,
    ),
  ];

  return groups
    .map((group) => ({ group, distance: gapOf(group, lines) }))
    .toSorted((a, b) => a.distance - b.distance)
    .reduce((joined, { group }) => join(joined, group), lines);
};

/**
 * @param {{ features: any[] }} trails the current map's trails
 * @param {{ features: any[] }} traced lines traced from the aerial photo, each naming its trail in `trailId`
 */
export const tidyTrails = (trails, traced = { features: [] }) => {
  const ids = new Set(trails.features.map(({ id }) => id));
  const unknown = traced.features.filter(
    ({ properties }) => !ids.has(properties.trailId),
  );
  if (unknown.length > 0)
    throw new Error(
      `Traced lines for trails that are not on the map: ${unknown
        .map(({ properties }) => properties.trailId)
        .join(', ')}`,
    );
  const lines = connectLines(
    new Map(
      trails.features.map(({ id, geometry }) => [
        id,
        traced.features
          .filter(({ properties }) => properties.trailId === id)
          .reduce(
            (line, trace) => retrace(line, trace.geometry.coordinates),
            geometry.coordinates,
          ),
      ]),
    ),
  );

  return {
    ...trails,
    features: trails.features.map((trail) => ({
      ...trail,
      geometry: { ...trail.geometry, coordinates: lines.get(trail.id) },
    })),
  };
};
