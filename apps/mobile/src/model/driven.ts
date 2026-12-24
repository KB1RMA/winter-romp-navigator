/**
 * Which trails this phone has been driven along, and in which years.
 *
 * A drive is remembered as crumbs: places passed, each with the line of travel there. A trail
 * counts when crumbs run along most of it, so crossing one does not.
 */
import { distanceMeters, type LngLat } from './geo.ts';

/** Without a time, as in some imported points, nothing is known about the ground between. */
export type DrivenFix = { lon: number; lat: number; at: number | null };
/** `axis` is the line of travel in degrees from 0 to 180, the same in both directions. */
export type Crumb = [lon: number, lat: number, axis: number];
/** By trail id, the years someone said they drove it. */
export type Marks = Record<string, number[]>;

export type TrailDrives = {
  /** Every year it was driven, recorded or marked by hand. Oldest first. */
  years: number[];
  /** The years this phone's positions cover most of it. */
  recorded: number[];
  /** Years they cover only some of it. */
  partly: number[];
};

const METERS_PER_DEGREE = 111_195;
const STEP_M = 5;
/** Positions further apart than this say nothing about the ground between them. */
const MAX_GAP_M = 60;
const MAX_GAP_MS = 30_000;
/** Less movement than this is GPS drift. */
const MIN_STEP_M = 3;
/** Crumbs this close, heading the same way, are one. */
const SAME_CRUMB_M = 8;
/** GPS error plus a hand-drawn line. */
const ON_TRAIL_M = 15;
const SAME_AXIS_DEGREES = 45;
const DRIVEN_SHARE = 0.75;
const PARTLY_SHARE = 0.25;

const flat = ([lon, lat]: LngLat) => ({
  x: lon * METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180),
  y: lat * METERS_PER_DEGREE,
});

const axisOf = (from: LngLat, to: LngLat) => {
  const [a, b] = [flat(from), flat(to)];
  // Flattened at one latitude, or the small change in scale would skew the angle.
  const east =
    (b.x / Math.cos((to[1] * Math.PI) / 180) -
      a.x / Math.cos((from[1] * Math.PI) / 180)) *
    Math.cos((from[1] * Math.PI) / 180);
  const degrees = (Math.atan2(east, b.y - a.y) * 180) / Math.PI;

  return Math.round(degrees + 360) % 180;
};

const axisGap = (a: number, b: number) => {
  const gap = Math.abs(a - b) % 180;

  return Math.min(gap, 180 - gap);
};

/** Points every few meters from one place to another, ending before the second. */
const stepsBetween = (from: LngLat, to: LngLat): LngLat[] => {
  const count = Math.max(1, Math.ceil(distanceMeters(from, to) / STEP_M));

  return Array.from({ length: count }, (_, index) => [
    from[0] + ((to[0] - from[0]) * index) / count,
    from[1] + ((to[1] - from[1]) * index) / count,
  ]);
};

/** The crumbs from one place to the next, if the two say anything about the ground between. */
const crumbsBetween = (from: LngLat, to: LngLat, distance: number): Crumb[] => {
  if (distance > MAX_GAP_M) return [];
  const axis = axisOf(from, to);

  return stepsBetween(from, to).map(([lon, lat]): Crumb => [lon, lat, axis]);
};

/**
 * The crumbs along these positions, going on from `anchor`, the last one that counted.
 *
 * A crawling truck moves less than GPS drifts between positions, so distance is measured
 * from the anchor until it is far enough to mean something.
 */
export const crumbsFrom = (anchor: DrivenFix | null, fixes: DrivenFix[]) =>
  fixes.reduce<{ anchor: DrivenFix | null; crumbs: Crumb[] }>(
    (walked, next) => {
      const { anchor: previous, crumbs } = walked;
      if (next.at === null) return { anchor: null, crumbs };
      if (previous?.at === null || previous === null)
        return { anchor: next, crumbs };
      const elapsed = next.at - previous.at;
      if (elapsed <= 0) return walked;
      const from: LngLat = [previous.lon, previous.lat];
      const to: LngLat = [next.lon, next.lat];
      const distance = distanceMeters(from, to);
      const stale = elapsed > MAX_GAP_MS;
      if (distance < MIN_STEP_M)
        return stale ? { anchor: next, crumbs } : walked;
      if (!stale) crumbs.push(...crumbsBetween(from, to, distance));

      return { anchor: next, crumbs };
    },
    { anchor, crumbs: [] },
  );

export const crumbsAlong = (fixes: DrivenFix[]) =>
  crumbsFrom(null, fixes).crumbs;

const crumbKey = ([lon, lat, axis]: Crumb) => {
  const { x, y } = flat([lon, lat]);

  return [
    Math.round(x / SAME_CRUMB_M),
    Math.round(y / SAME_CRUMB_M),
    Math.round(axis / SAME_AXIS_DEGREES) % (180 / SAME_AXIS_DEGREES),
  ].join(':');
};

/** Adds the crumbs that are news. Returns `known` itself when none are. */
export const addCrumbs = (known: Crumb[], fresh: Crumb[]): Crumb[] => {
  if (fresh.length === 0) return known;
  const keys = new Set(known.map(crumbKey));
  const added = [
    ...new Map(fresh.map((crumb) => [crumbKey(crumb), crumb])),
  ].flatMap(([key, crumb]) => (keys.has(key) ? [] : [crumb]));

  return added.length === 0 ? known : [...known, ...added];
};

const cellOf = ({ x, y }: { x: number; y: number }) => [
  Math.floor(x / ON_TRAIL_M),
  Math.floor(y / ON_TRAIL_M),
];

/** Crumbs by the square of ground they are in, so each look takes in only its neighbors. */
const gridOf = (crumbs: Crumb[]) =>
  crumbs.reduce((grid, crumb) => {
    const spot = flat([crumb[0], crumb[1]]);
    const key = cellOf(spot).join(':');
    const entry = { ...spot, axis: crumb[2] };
    const cell = grid.get(key);
    // Filled in place: copying it for every crumb would take far too long.
    if (cell) cell.push(entry);
    else grid.set(key, [entry]);

    return grid;
  }, new Map<string, { x: number; y: number; axis: number }[]>());

type Sample = { at: LngLat; axis: number };

const samplesOf = (line: LngLat[]): Sample[] =>
  line.slice(1).flatMap((to, index) => {
    const from = line[index] ?? to;
    const axis = axisOf(from, to);

    return stepsBetween(from, to).map((at) => ({ at, axis }));
  });

/** The share of a trail that has a crumb beside it, heading along it. */
const shareDriven = (samples: Sample[], grid: ReturnType<typeof gridOf>) => {
  const near = samples.filter(({ at, axis }) => {
    const spot = flat(at);
    const [column = 0, row = 0] = cellOf(spot);

    return [-1, 0, 1].some((dx) =>
      [-1, 0, 1].some((dy) =>
        grid
          .get(`${String(column + dx)}:${String(row + dy)}`)
          ?.some(
            (crumb) =>
              Math.hypot(crumb.x - spot.x, crumb.y - spot.y) <= ON_TRAIL_M &&
              axisGap(crumb.axis, axis) <= SAME_AXIS_DEGREES,
          ),
      ),
    );
  });

  return samples.length === 0 ? 0 : near.length / samples.length;
};

/** What is known about each trail, from recorded crumbs by year and from marks. */
export const drivesOf = (
  trails: { id: string; line: LngLat[] }[],
  crumbsByYear: Record<number, Crumb[]>,
  marks: Marks,
): Map<string, TrailDrives> => {
  const grids = Object.entries(crumbsByYear)
    .map(([year, crumbs]) => ({ year: Number(year), grid: gridOf(crumbs) }))
    .sort((a, b) => a.year - b.year);

  return new Map(
    trails.map(({ id, line }) => {
      const samples = samplesOf(line);
      const shares = grids.map(({ year, grid }) => ({
        year,
        share: shareDriven(samples, grid),
      }));
      const recorded = shares
        .filter(({ share }) => share >= DRIVEN_SHARE)
        .map(({ year }) => year);
      const years = [...new Set([...recorded, ...(marks[id] ?? [])])].sort(
        (a, b) => a - b,
      );
      const partly = shares
        .filter(
          ({ year, share }) => share >= PARTLY_SHARE && !years.includes(year),
        )
        .map(({ year }) => year);

      return [id, { years, recorded, partly }];
    }),
  );
};

export const describeDrives = ({ years, partly }: TrailDrives) => {
  if (years.length > 0) return `Driven ${years.join(', ')}`;

  return partly.length > 0
    ? `Drove part of it ${partly.join(', ')}`
    : 'Not marked as driven';
};
