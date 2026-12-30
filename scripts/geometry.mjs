const METERS_PER_DEGREE = 111_195;
const SAMPLE_SPACING_M = 5;
/** Lines this close are the same trail, given GPS error and hand drawing. */
const SAME_TRAIL_M = 15;

/** Flat x/y meters, accurate enough across a few miles. */
export const toMeters = ([lon, lat]) => [
  lon * METERS_PER_DEGREE * Math.cos((44.61 * Math.PI) / 180),
  lat * METERS_PER_DEGREE,
];

export const segments = (line) =>
  line.slice(1).map((point, index) => [toMeters(line[index]), toMeters(point)]);

export const project = ([px, py], [[ax, ay], [bx, by]]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared),
        );

  return {
    distance: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)),
    t,
    bearing: (Math.atan2(dx, dy) * 180) / Math.PI,
  };
};

export const nearest = (point, line) =>
  segments(line)
    .map((segment, index) => ({ ...project(toMeters(point), segment), index }))
    .reduce((best, next) => (next.distance < best.distance ? next : best));

/** Points along a line, in meters, evenly spread. */
export const samples = (line) =>
  segments(line).flatMap(([[ax, ay], [bx, by]]) => {
    const count = Math.max(
      1,
      Math.ceil(Math.hypot(bx - ax, by - ay) / SAMPLE_SPACING_M),
    );

    return Array.from({ length: count }, (_, i) => [
      ax + ((bx - ax) * i) / count,
      ay + ((by - ay) * i) / count,
    ]);
  });

/** The share of `line` that runs along any of `others`. */
export const coverage = (line, others, tolerance = SAME_TRAIL_M) => {
  const points = samples(line);
  const targets = others.flatMap(segments);
  const close = points.filter((point) =>
    targets.some((segment) => project(point, segment).distance <= tolerance),
  );

  return close.length / points.length;
};

/** The share of `line` that runs along `other`. */
export const overlap = (line, other, tolerance = SAME_TRAIL_M) =>
  coverage(line, [other], tolerance);
