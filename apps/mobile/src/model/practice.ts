import { distanceMeters, type LngLat } from './geo.ts';
import type { Network, NetworkTrail, Way } from './network.ts';
import { bearingBetween, type Fix, pointAlong } from './trailMatch.ts';

/**
 * A made-up drive, for trying the driving view away from the event.
 *
 * It only ever produces positions for that view. Nothing here is shared, recorded or sent.
 */
export type Practice = {
  trailId: string;
  /** Meters along the trail's line. */
  at: number;
  way: Way;
  /** Trails already driven, so the drive does not go around in circles. */
  driven: string[];
  /** Nowhere left to go without driving a one-way trail the wrong way. */
  finished: boolean;
  /** Plays a lost signal: the truck keeps moving, but no positions arrive. */
  signal: boolean;
};

/** About 11 mph. */
const SPEED = 5;
/** Trails that end this close to a junction lead into it. */
const REACHES_M = 30;
/** Not worth turning onto for less. */
const MIN_LEG_M = 60;
/** Further than this from every trail, nobody is at the event. */
const AWAY_M = 3_000;

const findTrail = (network: Network, id: string) =>
  network.trails.find((trail) => trail.id === id);

const left = (trail: NetworkTrail, at: number, way: Way) =>
  way === 'forward' ? trail.length - at : at;

const isOpen = ({ unconfirmed, frozenOnly }: NetworkTrail) =>
  !unconfirmed && !frozenOnly;

/** Starts at the beginning of this trail, or of the longest open one. */
export const startPractice = (
  network: Network,
  trailId: string,
): Practice | null => {
  const [longest] = network.trails
    .filter(isOpen)
    .sort((a, b) => b.length - a.length);
  const trail = findTrail(network, trailId) ?? longest;
  if (!trail) return null;
  const way = trail.oneWay ?? 'forward';

  return {
    trailId: trail.id,
    at: way === 'forward' ? 0 : trail.length,
    way,
    driven: [trail.id],
    finished: false,
    signal: true,
  };
};

/** The best way on from the end of a trail: new ground first, then the longest. Never against a one-way trail. */
const wayOn = (network: Network, practice: Practice, end: number) => {
  const [next] = network.junctions
    .filter(({ visits }) =>
      visits.some(
        ({ trailId, at }) =>
          trailId === practice.trailId && Math.abs(at - end) <= REACHES_M,
      ),
    )
    .flatMap(({ exits }) => exits.flatMap(({ trails }) => trails))
    .flatMap(({ trailId, forward, at }) => {
      const trail = findTrail(network, trailId);
      const way: Way = forward ? 'forward' : 'backward';

      return trail &&
        trailId !== practice.trailId &&
        isOpen(trail) &&
        (trail.oneWay === null || trail.oneWay === way) &&
        left(trail, at, way) >= MIN_LEG_M
        ? [
            {
              trailId,
              at,
              way,
              length: left(trail, at, way),
              isNew: !practice.driven.includes(trailId),
            },
          ]
        : [];
    })
    .sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.length - a.length);

  return next;
};

/** Where the truck is after this many seconds. */
export const drivePractice = (
  network: Network,
  practice: Practice,
  seconds: number,
): Practice => {
  const trail = findTrail(network, practice.trailId);
  if (!trail || practice.finished) return practice;
  const meters = SPEED * seconds;
  const { way } = practice;
  if (left(trail, practice.at, way) > meters)
    return {
      ...practice,
      at: practice.at + (way === 'forward' ? meters : -meters),
    };

  const end = way === 'forward' ? trail.length : 0;
  const next = wayOn(network, practice, end);
  if (next)
    return {
      ...practice,
      trailId: next.trailId,
      at: next.at,
      way: next.way,
      driven: [...practice.driven, next.trailId],
    };

  // A dead end. Going back is fine unless the trail is one-way.
  return trail.oneWay === null
    ? { ...practice, at: end, way: way === 'forward' ? 'backward' : 'forward' }
    : { ...practice, at: end, finished: true };
};

/** Drives back the way it came, even against a one-way trail: that is how to see the warning. */
export const turnAround = (practice: Practice): Practice => ({
  ...practice,
  way: practice.way === 'forward' ? 'backward' : 'forward',
  finished: false,
});

/** The position a phone in the made-up truck would report. */
export const practiceFix = (
  network: Network,
  { trailId, at, way, finished }: Practice,
  now: number,
): Fix => {
  const trail = findTrail(network, trailId);
  const [lon, lat] = pointAlong(trail, at);
  const behind = pointAlong(trail, Math.max(0, at - 3));
  const ahead = pointAlong(trail, Math.min(trail?.length ?? 0, at + 3));
  const heading =
    way === 'forward'
      ? bearingBetween(behind, ahead)
      : bearingBetween(ahead, behind);

  return {
    lon,
    lat,
    accuracy: 5,
    heading: finished ? null : heading,
    speed: finished ? 0 : SPEED,
    at: now,
  };
};

/** Whether this place is nowhere near the event, so a practice drive is worth offering. */
export const isAway = (network: Network, point: LngLat) =>
  network.trails.every(({ line }) =>
    line.every((spot) => distanceMeters(spot, point) > AWAY_M),
  );
