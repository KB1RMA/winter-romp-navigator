import type { LngLat } from './geo';

/** How the trails connect, as built by `scripts/network.mjs`. Distances are meters along a trail's line. */
export type NetworkTrail = {
  id: string;
  name: string;
  notes: string;
  direction: 'one-way' | 'mixed' | 'disputed' | 'unmarked';
  /** Along the line or against it. Null unless the direction is settled. */
  oneWay: Way | null;
  frozenOnly: boolean;
  /** Only on the older map, so it may be gone. */
  unconfirmed: boolean;
  difficulty: 'easy' | 'moderate' | 'hard' | null;
  line: LngLat[];
  length: number;
  /** Feet above sea level at every `profileStep`, or null where there is no survey. */
  profile: number[] | null;
  /** `mapped` is false for channels worked out from the shape of the ground. */
  crossings: { at: number; mapped: boolean; name: string | null }[];
};

/** `forward` follows the order of the points in a trail's line. */
export type Way = 'forward' | 'backward';

export type Junction = {
  id: string;
  coordinates: LngLat;
  visits: { trailId: string; at: number }[];
  /** Ways out. Trails that leave on the same ground share one. */
  exits: {
    bearing: number;
    trails: { trailId: string; forward: boolean; at: number }[];
  }[];
};

export type Network = {
  trails: NetworkTrail[];
  profileStep: number;
  junctions: Junction[];
};

/**
 * What is known about driving this way:
 * - `allowed`, `against`: with or against a settled one-way direction
 * - `unconfirmed`: maps or drives disagree, or the trail itself is unconfirmed. Never show it as a direction
 * - `unmarked`: no map says anything
 */
export type DirectionCheck = 'allowed' | 'against' | 'unconfirmed' | 'unmarked';

/** Checks every trail that shares this ground, each with the way it would be driven. */
export const checkDirection = (
  driven: { trail: NetworkTrail; way: Way }[],
): DirectionCheck => {
  const settled = new Set(
    driven
      .filter(({ trail }) => !trail.unconfirmed && trail.oneWay !== null)
      .map(({ trail, way }) => trail.oneWay === way),
  );
  // One doubtful name on this ground is enough: a wrong answer can put two trucks nose to nose.
  const doubtful =
    settled.size > 1 ||
    driven.some(
      ({ trail }) =>
        trail.direction === 'disputed' ||
        trail.direction === 'mixed' ||
        (trail.direction === 'one-way' && trail.oneWay === null),
    ) ||
    driven.every(({ trail }) => trail.unconfirmed);
  if (doubtful) return 'unconfirmed';
  if (settled.size === 0) return 'unmarked';

  return settled.has(true) ? 'allowed' : 'against';
};
