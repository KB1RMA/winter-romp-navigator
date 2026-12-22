/**
 * How steep a trail is, from the heights along its line.
 *
 * The drawn line can sit a few meters off the real trail, so grades are measured over 30 m and every number is rough.
 */
import { bearingBetween } from './trailMatch.ts';
import { distanceMeters, type LngLat } from './geo.ts';
import type { NetworkTrail, Way } from './network.ts';

/** Percent. How rare each is on the Romp trails is in `docs/terrain.md`. */
export const STEEP = 10;
export const VERY_STEEP = 15;
const SPAN_M = 30;
/** Smaller rises and dips than this may only be a line drawn beside the trail. */
const WOBBLE_FT = 3;
const LOOP_M = 40;

/** Meters along the way of travel, and feet above sea level. */
export type Height = { at: number; feet: number };
/** `percent` is the steepest part; negative is downhill. */
export type Hill = { from: number; to: number; percent: number };

const FEET = 3.28084;

/** A trail's heights as someone going this way meets them, or null where there is no survey. */
export const heightsAlong = (
  { profile, length }: Pick<NetworkTrail, 'profile' | 'length'>,
  step: number,
  way: Way,
): Height[] | null => {
  if (!profile) return null;
  const heights = profile.map((feet, index) => ({ at: index * step, feet }));

  return way === 'forward'
    ? heights
    : heights.map(({ at, feet }) => ({ at: length - at, feet })).reverse();
};

const feetAt = (heights: Height[], at: number) => {
  const after = heights.findIndex((height) => height.at >= at);
  const next = heights[after] ?? heights.at(-1);
  const last = heights[after - 1] ?? next;
  if (!next || !last) return 0;
  const gap = next.at - last.at;

  return gap === 0
    ? next.feet
    : last.feet + ((next.feet - last.feet) * (at - last.at)) / gap;
};

/** The grade around each height, in percent. */
export const gradesOf = (heights: Height[]): number[] => {
  const end = heights.at(-1)?.at ?? 0;

  return heights.map(({ at }) => {
    const from = Math.max(0, Math.min(at - SPAN_M / 2, end - SPAN_M));
    const to = Math.min(end, from + SPAN_M);

    return to - from < SPAN_M / 2
      ? 0
      : ((feetAt(heights, to) - feetAt(heights, from)) / FEET / (to - from)) *
          100;
  });
};

/** 0 for gentle, 1 for steep, 2 for very steep. */
export const steepness = (percent: number) => {
  const size = Math.round(Math.abs(percent));
  if (size >= VERY_STEEP) return 2;

  return size >= STEEP ? 1 : 0;
};

/** Every steep stretch, nearest first. */
export const hillsOf = (heights: Height[]): Hill[] => {
  const end = heights.at(-1)?.at ?? 0;

  return gradesOf(heights)
    .map((percent, index) => ({ percent, at: heights[index]?.at ?? 0 }))
    .reduce<(Hill & { open: boolean })[]>((hills, { percent, at }) => {
      const last = hills.at(-1);
      if (steepness(percent) === 0)
        return last?.open
          ? [...hills.slice(0, -1), { ...last, open: false }]
          : hills;
      if (last?.open && Math.sign(last.percent) === Math.sign(percent))
        return [
          ...hills.slice(0, -1),
          {
            ...last,
            to: Math.min(end, at + SPAN_M / 2),
            percent:
              Math.abs(percent) > Math.abs(last.percent)
                ? percent
                : last.percent,
          },
        ];

      return [
        ...hills,
        {
          from: Math.max(0, at - SPAN_M / 2),
          to: Math.min(end, at + SPAN_M / 2),
          percent,
          open: true,
        },
      ];
    }, [])
    .map(({ from, to, percent }) => ({
      from,
      to,
      percent: Math.round(percent),
    }));
};

/** The part of the ground from here on, with `at` counted from here. */
export const heightsFrom = (
  heights: Height[],
  here: number,
  range: number,
): Height[] => {
  const end = Math.min(here + range, heights.at(-1)?.at ?? 0);
  if (end <= here) return [];

  return [
    here,
    ...heights.map(({ at }) => at).filter((at) => at > here && at < end),
    end,
  ].map((at) => ({ at: at - here, feet: feetAt(heights, at) }));
};

/** Total climb and descent in feet, leaving out wobbles too small to trust. */
export const climbOf = (heights: Height[]) => {
  const { up, down } = heights.reduce(
    (sum, { feet }) => {
      const change = feet - sum.level;
      if (Math.abs(change) < WOBBLE_FT) return sum;

      return change > 0
        ? { ...sum, up: sum.up + change, level: feet }
        : { ...sum, down: sum.down - change, level: feet };
    },
    { up: 0, down: 0, level: heights[0]?.feet ?? 0 },
  );

  return { up, down };
};

const SIDES = [
  'North',
  'Northeast',
  'East',
  'Southeast',
  'South',
  'Southwest',
  'West',
  'Northwest',
];

const sideOf = (from: LngLat, to: LngLat) =>
  SIDES[Math.round(bearingBetween(from, to) / 45) % 8] ?? '';

/** Names the two ends of a line, so a profile can be read without knowing which way it was drawn. */
export const endsOf = (line: LngLat[]): [start: string, finish: string] => {
  const [first = [0, 0]] = line;
  const last = line.at(-1) ?? first;
  if (distanceMeters(first, last) > LOOP_M)
    return [`${sideOf(last, first)} end`, `${sideOf(first, last)} end`];
  // Out of the way of the loop's own start, to tell which way round it goes.
  const away =
    line.find((point) => distanceMeters(first, point) > LOOP_M) ?? last;

  return [
    `Loop, leaving ${sideOf(first, away).toLowerCase()}`,
    'Back at start',
  ];
};
