import { distanceMeters, type LngLat } from './geo.ts';
import type { Network, NetworkTrail, Way } from './network.ts';
import { bearingBetween, type Fix, pointAlong } from './trailMatch.ts';

/** Part of a drive: one trail, from one place along its line to another. Backward when `to` is less. */
type Leg = { trailId: string; from: number; to: number };

/** Something a truck does before it can drive on, such as rolling back. */
type Move = { speed: number; seconds: number };

type Truck = {
  /** The same for the whole drive, so it always gets stuck in the same places. */
  number: number;
  /** Meters along the route. Negative while still lined up behind the start. */
  at: number;
  /** Meters per second. Negative while rolling back. */
  speed: number;
  /** What is left of getting unstuck. Empty while driving. */
  moves: Move[];
  /** The last hard spot it dealt with, in meters along the route. */
  passed: number;
};

/**
 * A made-up drive, for trying the driving view away from the event.
 *
 * It goes the way the event does: a few trucks close together at walking pace, getting stuck on
 * short, steep hills and holding up everyone behind. It only ever produces positions for that view.
 * Nothing here is shared, recorded or sent.
 */
export type Practice = {
  route: Leg[];
  /** The one in front first. */
  trucks: Truck[];
  /** The number of the truck with this device in it. */
  own: number;
  /** Nowhere left to go without driving a one-way trail the wrong way. */
  finished: boolean;
  /** Plays a lost signal: the truck keeps moving, but no positions arrive. */
  signal: boolean;
  /** Plays the drive faster than real time. */
  faster: boolean;
};

export type PracticeStatus = 'driving' | 'stuck' | 'waiting' | 'finished';

/** How many times faster than real a drive can play. */
export const FASTER = 4;
/** Meters per second on level ground. The easy trails are a fast walk. */
const PACE = { easy: 2.2, moderate: 1.3, hard: 0.8 };
const UNKNOWN_PACE = 1.3;
const GAP_M = 12;
/** Room to roll back into. */
const STUCK_GAP_M = 25;
/** Steep over this far is a hill people get stuck on. The survey has a height every 10 m, so real ledges are steeper. */
const HILL_M = 20;
const STEEP = 0.06;
/** Hard trails have rocks and holes as well as hills. */
const ROUGH_EVERY_M = { easy: 0, moderate: 250, hard: 100 };
const STUCK_CHANCE = 0.65;
/** Trails that end this close to a junction lead into it. */
const REACHES_M = 30;
/** Not worth turning onto for less. */
const MIN_LEG_M = 60;
/** How far ahead of the first truck the route is planned. */
const PLAN_M = 60;
/** Further than this from every trail, nobody is at the event. */
const AWAY_M = 3_000;
const FEET = 0.3048;

/** From 0 to 1, and always the same for the same words. Drives can be repeated and tested. */
const chance = (...words: (string | number)[]) => {
  const text = words.join('/');
  const hash = Array.from({ length: text.length }).reduce<number>(
    (sum, _, index) =>
      Math.imul(sum ^ text.charCodeAt(index), 16_777_619) >>> 0,
    2_166_136_261,
  );

  // The last letters barely reach the high bits without another stir.
  return (Math.imul(hash ^ (hash >>> 15), 2_246_822_507) >>> 0) / 2 ** 32;
};

const findTrail = (network: Network, id: string) =>
  network.trails.find((trail) => trail.id === id);

const lengthOf = ({ from, to }: Leg) => Math.abs(to - from);

const routeLength = (route: Leg[]) =>
  route.reduce((sum, leg) => sum + lengthOf(leg), 0);

const isOpen = ({ unconfirmed, frozenOnly }: NetworkTrail) =>
  !unconfirmed && !frozenOnly;

/** The trail, place and way at this many meters along the route. */
const locate = (route: Leg[], at: number) => {
  const { leg, along } = route.reduce<{
    leg: Leg | null;
    along: number;
    start: number;
  }>(
    (found, next) =>
      found.leg === null || at >= found.start
        ? {
            leg: next,
            along: at - found.start,
            start: found.start + lengthOf(next),
          }
        : found,
    { leg: null, along: 0, start: 0 },
  );
  if (!leg) return null;
  const way: Way = leg.to >= leg.from ? 'forward' : 'backward';
  const gone = Math.min(lengthOf(leg), Math.max(0, along));

  return {
    trailId: leg.trailId,
    at: leg.from + (way === 'forward' ? gone : -gone),
    way,
  };
};

/** Rise over run for the next stretch. Zero where there is no survey. */
const climb = (
  network: Network,
  trail: NetworkTrail,
  at: number,
  way: Way,
  meters: number,
) => {
  const height = (spot: number) =>
    trail.profile?.[
      Math.round(
        Math.min(trail.length, Math.max(0, spot)) / network.profileStep,
      )
    ];
  const here = height(at);
  const there = height(at + (way === 'forward' ? meters : -meters));

  return here === undefined || there === undefined
    ? 0
    : ((there - here) * FEET) / meters;
};

/** Whether trucks get stuck around here: at the foot of a steep hill, or on rough ground. */
const isHardSpot = (network: Network, route: Leg[], at: number) => {
  const place = locate(route, at);
  const trail = place && findTrail(network, place.trailId);
  if (!trail) return false;
  const rough = ROUGH_EVERY_M[trail.difficulty ?? 'moderate'];
  const isSteep = (spot: number) =>
    climb(network, trail, spot, place.way, HILL_M) >= STEEP;
  const before = place.at + (place.way === 'forward' ? -10 : 10);

  return (
    (isSteep(place.at) && !isSteep(before)) ||
    (rough > 0 &&
      Math.floor(place.at / rough) !== Math.floor((place.at - 3) / rough))
  );
};

/** Spins, slides back a little, and has another go, up to three times. */
const getUnstuck = (truck: number, spot: string): Move[] => {
  const pick = (what: string, from: number, to: number) =>
    Math.round(from + chance(truck, spot, what) * (to - from));

  return Array.from({ length: pick('tries', 1, 3) }).flatMap((_, turn) => {
    const roll = pick(`roll ${String(turn)}`, 0, 4);

    return [
      { speed: 0, seconds: pick(`spin ${String(turn)}`, 6, 20) },
      { speed: -1.5, seconds: roll },
      { speed: 0, seconds: pick(`think ${String(turn)}`, 4, 12) },
      { speed: 1.5, seconds: roll },
    ].filter(({ seconds }) => seconds > 0);
  });
};

/** The best way on from the end of the route: new ground first, then the longest. Never against a one-way trail. */
const wayOn = (network: Network, route: Leg[]): Leg | null => {
  const last = route.at(-1);
  const trail = last && findTrail(network, last.trailId);
  if (!trail) return null;
  const [next] = network.junctions
    .filter(({ visits }) =>
      visits.some(
        ({ trailId, at }) =>
          trailId === last.trailId && Math.abs(at - last.to) <= REACHES_M,
      ),
    )
    .flatMap(({ exits }) => exits.flatMap(({ trails }) => trails))
    .flatMap(({ trailId, forward, at }) => {
      const other = findTrail(network, trailId);
      const leg = { trailId, from: at, to: forward ? (other?.length ?? 0) : 0 };

      return other &&
        trailId !== last.trailId &&
        isOpen(other) &&
        (other.oneWay === null ||
          other.oneWay === (forward ? 'forward' : 'backward')) &&
        lengthOf(leg) >= MIN_LEG_M
        ? [leg]
        : [];
    })
    .map((leg) => ({
      leg,
      isNew: route.every(({ trailId }) => trailId !== leg.trailId),
    }))
    .sort(
      (a, b) =>
        Number(b.isNew) - Number(a.isNew) || lengthOf(b.leg) - lengthOf(a.leg),
    );
  if (next) return next.leg;

  // A dead end. Going back is fine unless the trail is one-way.
  return trail.oneWay === null
    ? {
        trailId: trail.id,
        from: last.to,
        to: last.to > trail.length / 2 ? 0 : trail.length,
      }
    : null;
};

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
  const count = 3 + Math.floor(chance(trail.id, 'trucks') * 3);

  return {
    route: [
      trail.oneWay === 'backward'
        ? { trailId: trail.id, from: trail.length, to: 0 }
        : { trailId: trail.id, from: 0, to: trail.length },
    ],
    trucks: Array.from({ length: count }, (_, place) => ({
      number: place + 1,
      at: (1 - place) * GAP_M,
      speed: 0,
      moves: [],
      passed: 0,
    })),
    own: 2,
    finished: false,
    signal: true,
    faster: false,
  };
};

/** One second for one truck, which never runs into the one ahead. */
const driveTruck = (
  network: Network,
  route: Leg[],
  end: number,
  truck: Truck,
  ahead: Truck | undefined,
): Truck => {
  const [move, ...later] = truck.moves;
  if (move)
    return {
      ...truck,
      at: truck.at + move.speed,
      speed: move.speed,
      moves:
        move.seconds > 1
          ? [{ ...move, seconds: move.seconds - 1 }, ...later]
          : later,
    };

  const place = locate(route, truck.at);
  const trail = place ? findTrail(network, place.trailId) : undefined;
  if (!place || !trail) return truck;

  if (
    truck.at > truck.passed + HILL_M &&
    isHardSpot(network, route, truck.at)
  ) {
    const spot = `${place.trailId} ${String(Math.round(place.at))}`;

    return {
      ...truck,
      speed: 0,
      passed: truck.at,
      moves:
        chance(truck.number, spot) < STUCK_CHANCE
          ? getUnstuck(truck.number, spot)
          : [],
    };
  }

  const slope = Math.abs(climb(network, trail, place.at, place.way, 10));
  const pace =
    ((trail.difficulty ? PACE[trail.difficulty] : UNKNOWN_PACE) *
      (0.9 + chance(truck.number, 'pace') * 0.3)) /
    (1 + 4 * slope);
  const room = ahead
    ? ahead.at - truck.at - (ahead.moves.length > 0 ? STUCK_GAP_M : GAP_M)
    : end - truck.at;
  const speed = Math.max(0, Math.min(pace, room));

  return { ...truck, at: truck.at + speed, speed };
};

/** Where everyone is one second later. */
export const drivePractice = (
  network: Network,
  practice: Practice,
): Practice => {
  const [lead] = practice.trucks;
  if (!lead) return practice;
  const next =
    lead.at + PLAN_M > routeLength(practice.route)
      ? wayOn(network, practice.route)
      : null;
  const route = next ? [...practice.route, next] : practice.route;
  const end = routeLength(route);
  const trucks = practice.trucks.reduce<Truck[]>(
    (moved, truck) => [
      ...moved,
      driveTruck(network, route, end, truck, moved.at(-1)),
    ],
    [],
  );

  return { ...practice, route, trucks, finished: (trucks[0]?.at ?? 0) >= end };
};

/** Everyone drives back the way they came, even against a one-way trail: that is how to see the warning. */
export const turnAround = (practice: Practice): Practice => {
  const end = routeLength(practice.route);
  const trucks = practice.trucks
    .map((truck) => ({
      ...truck,
      at: end - truck.at,
      passed: end - truck.at,
      speed: 0,
      moves: [],
    }))
    .reverse();

  return {
    ...practice,
    route: practice.route
      .map(({ trailId, from, to }) => ({ trailId, from: to, to: from }))
      .reverse(),
    trucks,
    finished: false,
  };
};

const ownTruck = ({ trucks, own }: Practice) =>
  trucks.find(({ number }) => number === own);

/** Why the truck is or is not moving, and its place in line. */
export const describePractice = (practice: Practice) => {
  const { trucks, finished } = practice;
  const own = ownTruck(practice);
  const place = own ? trucks.indexOf(own) + 1 : 0;
  const stopped = own?.speed === 0;
  const status: PracticeStatus = own?.moves.length
    ? 'stuck'
    : stopped && finished
      ? 'finished'
      : stopped && place > 1
        ? 'waiting'
        : 'driving';

  return { status, place, count: trucks.length };
};

/** The trail the made-up truck is really on, to check answers against. */
export const practicePlace = (practice: Practice) =>
  locate(practice.route, ownTruck(practice)?.at ?? 0);

/** GPS wanders by a few meters, and keeps wandering while the truck is stuck. */
const wander = ([lon, lat]: LngLat, seconds: number): LngLat => [
  lon + (Math.sin(seconds / 23) * 3 + Math.sin(seconds / 7) * 0.7) / 79_000,
  lat + (Math.cos(seconds / 31) * 3 + Math.cos(seconds / 6) * 0.7) / 111_195,
];

/** The position a phone in the made-up truck would report. */
export const practiceFix = (
  network: Network,
  practice: Practice,
  now: number,
): Fix | null => {
  const place = practicePlace(practice);
  const trail = place ? findTrail(network, place.trailId) : undefined;
  if (!place || !trail) return null;
  const { at, way } = place;
  const speed = ownTruck(practice)?.speed ?? 0;
  const line = bearingBetween(
    pointAlong(trail, Math.max(0, at - 3)),
    pointAlong(trail, Math.min(trail.length, at + 3)),
  );
  // A phone reports the way it moves, so rolling back turns this around.
  const reversed = (way === 'backward') !== speed < 0;
  const [lon, lat] = wander(pointAlong(trail, at), now / 1000);

  return {
    lon,
    lat,
    accuracy: 6,
    heading: Math.abs(speed) < 0.5 ? null : (line + (reversed ? 180 : 0)) % 360,
    // Played faster, it covers more ground between positions.
    speed: Math.abs(speed) * (practice.faster ? FASTER : 1),
    at: now,
  };
};

/** The other trucks in the bunch. */
export const practiceTrucks = (network: Network, practice: Practice) =>
  practice.trucks
    .filter(({ number }) => number !== practice.own)
    .flatMap(({ number, at }) => {
      const place = locate(practice.route, at);
      if (!place) return [];
      const [lon, lat] = pointAlong(
        findTrail(network, place.trailId),
        place.at,
      );

      return [{ number, lon, lat }];
    });

/** Whether this place is nowhere near the event, so a practice drive is worth offering. */
export const isAway = (network: Network, point: LngLat) =>
  network.trails.every(({ line }) =>
    line.every((spot) => distanceMeters(spot, point) > AWAY_M),
  );
