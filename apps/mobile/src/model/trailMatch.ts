/**
 * Which trail a truck is on, from a stream of positions.
 *
 * Trails cross, fork, run side by side and share ground, so the nearest line is often the wrong one. This keeps a
 * belief for every trail, and one for being off them all, and moves it with the evidence of each position: how far
 * the line is given the accuracy, and whether it runs the way the truck is going. It only names a trail once one
 * stands out; otherwise it says so.
 */
import { distanceMeters, type LngLat } from './geo.ts';
import type { Network, NetworkTrail, Way } from './network';

export type Fix = {
  lon: number;
  lat: number;
  /** Meters, or null if the device did not say. */
  accuracy: number | null;
  heading: number | null;
  /** Meters per second. */
  speed: number | null;
  /** Epoch milliseconds. */
  at: number;
};

type Candidate = {
  /** Meters along the trail. */
  at: number;
  distance: number;
  /** The way the line runs here. */
  bearing: number;
  cost: number;
};

type Decision =
  | { status: 'on'; trailId: string; alongside: string[] }
  | { status: 'off' }
  | { status: 'unsure'; maybe: string[] };

export type MatchState = {
  /** The latest position, good or not. */
  fix: Fix | null;
  /** The latest one accurate enough to use. */
  used: Fix | null;
  beliefs: Record<string, number>;
  places: Record<string, Candidate>;
  /** The way the truck last moved, and where that was measured from. */
  course: { bearing: number | null; from: LngLat };
  /** The way it points. Unlike `course`, this stays put when it slides back down a hill. */
  facing: { bearing: number | null; from: LngLat };
  decision: Decision;
  /** Which way it drives the current trail, and how far. `turned` is how far it has since gone the other way. */
  way: { trailId: string; way: Way; turned: number; driven: number } | null;
};

export type Whereabouts =
  | { status: 'waiting' }
  /** The last position is too old to show as current. */
  | { status: 'old'; ageMs: number }
  /** `maybe` lists the trails it could be. */
  | { status: 'unsure'; reason: 'accuracy' | 'close-trails'; maybe: string[] }
  | { status: 'off' }
  | {
      status: 'on';
      trailId: string;
      /** Meters along that trail. */
      at: number;
      /** Null until the truck has moved. */
      way: Way | null;
      /** Meters driven that way. A few are not enough to warn about. */
      driven: number;
      /** Every trail on this ground, the current one first, with the way each is driven. */
      sharing: { trailId: string; way: Way | null }[];
    };

/** Positions older than this are not shown as current. */
export const MAX_AGE_MS = 10_000;
/** Beyond this, a position fits too many trails to say anything. */
export const MAX_ACCURACY_M = 40;

const OFF = 'off';
/** How far drawn lines and recorded drives usually disagree: 9 in 10 recorded points were within 13 m. */
const MAP_ERROR_M = 8;
/** Past this many standard deviations, being off every trail is the better story. */
const OFF_SPREADS = 2.5;
const OFF_COST = OFF_SPREADS ** 2 / 2 + 0.3;
const SEARCH_M = 150;
const MAX_COST = 12;
/** Positions this close together share most of their error, so they count as less than one piece of evidence. */
const EVIDENCE_M = 10;
/** The share of old evidence kept with each new piece. Keeps a steady GPS offset from adding up to certainty. */
const MEMORY = 0.8;
const SWITCH = 0.03;
const NAME_IT = 0.8;
const KEEP_IT = 0.6;
const WORTH_MENTIONING = 0.15;
const SHARED_GROUND_M = 10;
const MOVING_MPS = 1.5;
const TURNED_M = 15;
/** After a longer gap or jump, start over. */
const MAX_GAP_MS = 60_000;
const MAX_JUMP_M = 200;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Meters east and north of `origin`. */
const offset = ([lon0, lat0]: LngLat, [lon, lat]: LngLat) => ({
  x: (lon - lon0) * 111_195 * Math.cos(radians(lat0)),
  y: (lat - lat0) * 111_195,
});

export const bearingBetween = (from: LngLat, to: LngLat) => {
  const { x, y } = offset(from, to);

  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
};

/** How far apart two bearings are, from 0 to 180. */
export const angleBetween = (a: number, b: number) =>
  Math.abs(((a - b + 540) % 360) - 180);

/** The same, for a line that can be driven either way: 0 to 90. */
const lineAngle = (a: number, b: number) => {
  const angle = angleBetween(a, b);

  return Math.min(angle, 180 - angle);
};

const pointOf = ({ lon, lat }: Fix): LngLat => [lon, lat];

/** The likeliest spot on one trail, or null if it is nowhere near. */
const placeOn = (
  trail: NetworkTrail,
  fix: Fix,
  spread: number,
  course: number | null,
  previous: { at: number; moved: number } | null,
): Candidate | null => {
  const here = pointOf(fix);
  const points = trail.line.map((point) => offset(here, point));

  return points.reduce<{ along: number; best: Candidate | null }>(
    ({ along, best }, b, index) => {
      const a = points[index - 1];
      if (!a) return { along, best };
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const length = Math.hypot(dx, dy);
      if (length === 0) return { along, best };
      const t = Math.max(
        0,
        Math.min(1, -(a.x * dx + a.y * dy) / (length * length)),
      );
      const distance = Math.hypot(a.x + t * dx, a.y + t * dy);
      const at = along + t * length;
      const bearing = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
      const turn =
        course === null
          ? 0
          : Math.min(3, (lineAngle(course, bearing) / 25) ** 2 / 2);
      // Where a trail doubles back, stay on the part the truck was on.
      const skipped = previous
        ? Math.max(0, Math.abs(at - previous.at) - previous.moved - 20)
        : 0;
      // Past either end the trail is over, however well it lines up.
      const beyond =
        distance > MAP_ERROR_M &&
        ((index === 1 && t === 0) || (index === points.length - 1 && t === 1))
          ? 1.5
          : 0;
      const cost =
        beyond +
        distance ** 2 / (2 * spread ** 2) +
        turn +
        Math.min(3, skipped / 20);

      return {
        along: along + length,
        best:
          distance <= SEARCH_M && (!best || cost < best.cost)
            ? { at, distance, bearing, cost }
            : best,
      };
    },
    { along: 0, best: null },
  ).best;
};

const evenBeliefs = (network: Network) => {
  const keys = [...network.trails.map(({ id }) => id), OFF];

  return Object.fromEntries(keys.map((key) => [key, 1 / keys.length]));
};

export const startMatching = (network: Network): MatchState => ({
  fix: null,
  used: null,
  beliefs: evenBeliefs(network),
  places: {},
  course: { bearing: null, from: [0, 0] },
  facing: { bearing: null, from: [0, 0] },
  decision: { status: 'unsure', maybe: [] },
  way: null,
});

const usable = ({ accuracy }: Fix) =>
  accuracy !== null && accuracy <= MAX_ACCURACY_M;

/** How far the truck really moved. A parked one still jumps around. */
const movedSince = (last: Fix, fix: Fix) => {
  const distance = distanceMeters(pointOf(last), pointOf(fix));
  if (fix.speed !== null)
    return fix.speed < 0.5
      ? 0
      : Math.min(distance, (fix.speed * (fix.at - last.at)) / 1000);

  return distance > Math.max(last.accuracy ?? 0, fix.accuracy ?? 0)
    ? distance
    : 0;
};

const nextCourse = (
  course: MatchState['course'],
  fix: Fix,
): MatchState['course'] => {
  const here = pointOf(fix);
  if (fix.speed !== null && fix.speed >= MOVING_MPS && fix.heading !== null)
    return { bearing: fix.heading, from: here };
  // No heading worth using: wait until it has clearly gone somewhere.
  if (
    fix.speed !== null && fix.speed < 0.5
      ? true
      : distanceMeters(course.from, here) < Math.max(12, fix.accuracy ?? 0)
  )
    return course;

  return { bearing: bearingBetween(course.from, here), from: here };
};

const nextFacing = (
  facing: MatchState['facing'],
  course: number | null,
  here: LngLat,
): MatchState['facing'] =>
  facing.bearing !== null &&
  course !== null &&
  angleBetween(facing.bearing, course) > 120 &&
  distanceMeters(facing.from, here) < TURNED_M
    ? facing
    : { bearing: course, from: here };

/** Every trail on the same ground as this one, itself included. */
const sharingGround = (
  id: string,
  places: Record<string, Candidate>,
  trails: Map<string, NetworkTrail>,
) => {
  const own = places[id];
  if (!own) return [];
  const spot = pointAlong(trails.get(id), own.at);

  return Object.entries(places)
    .filter(
      ([other, place]) =>
        other === id ||
        (lineAngle(own.bearing, place.bearing) < 30 &&
          distanceMeters(spot, pointAlong(trails.get(other), place.at)) <=
            SHARED_GROUND_M),
    )
    .map(([other]) => other);
};

const decide = (
  previous: Decision,
  beliefs: Record<string, number>,
  places: Record<string, Candidate>,
  trails: Map<string, NetworkTrail>,
  spread: number,
): Decision => {
  const belief = (id: string) => beliefs[id] ?? 0;
  const reaches = (id: string) =>
    (places[id]?.distance ?? Infinity) <= OFF_SPREADS * spread;
  const ranked = Object.keys(places).sort((a, b) => belief(b) - belief(a));
  const [top] = ranked;
  const current = previous.status === 'on' ? previous.trailId : null;
  const share = (id: string) =>
    sharingGround(id, places, trails).reduce((sum, x) => sum + belief(x), 0);
  if (current !== null && reaches(current) && share(current) >= KEEP_IT)
    return {
      status: 'on',
      trailId: current,
      alongside: sharingGround(current, places, trails).filter(
        (id) => id !== current,
      ),
    };

  if (top !== undefined && reaches(top) && share(top) >= NAME_IT) {
    // A hill has its own name on a longer trail. The longer one is where the truck is going.
    const [first = top, ...rest] = sharingGround(top, places, trails).sort(
      (a, b) => (trails.get(b)?.length ?? 0) - (trails.get(a)?.length ?? 0),
    );

    return { status: 'on', trailId: first, alongside: rest };
  }

  if (belief(OFF) >= (previous.status === 'off' ? KEEP_IT : NAME_IT))
    return { status: 'off' };

  return {
    status: 'unsure',
    maybe: ranked.filter((id) => belief(id) >= WORTH_MENTIONING),
  };
};

const wayAlong = (
  course: number | null,
  place: Candidate | undefined,
): Way | null => {
  if (course === null || !place) return null;
  const angle = angleBetween(course, place.bearing);
  if (angle > 65 && angle < 115) return null;

  return angle <= 65 ? 'forward' : 'backward';
};

/** Backing up a little, or a three-point turn, is not driving the other way yet. */
const nextWay = (
  previous: MatchState['way'],
  trailId: string,
  seen: Way | null,
  moved: number,
): MatchState['way'] => {
  if (previous?.trailId !== trailId)
    return seen && { trailId, way: seen, turned: 0, driven: 0 };
  if (seen === null) return previous;
  if (seen === previous.way)
    return { ...previous, turned: 0, driven: previous.driven + moved };
  const turned = previous.turned + moved;

  return turned >= TURNED_M
    ? { trailId, way: seen, turned: 0, driven: turned }
    : { ...previous, turned };
};

/** Takes in one position. Out-of-order ones are ignored. */
export const matchFix = (
  network: Network,
  state: MatchState,
  fix: Fix,
): MatchState => {
  if (state.fix && fix.at <= state.fix.at) return state;
  if (!usable(fix)) return { ...state, fix };

  const last = state.used;
  const lost =
    !last ||
    fix.at - last.at > MAX_GAP_MS ||
    distanceMeters(pointOf(last), pointOf(fix)) > MAX_JUMP_M;
  const before = lost
    ? {
        ...startMatching(network),
        course: {
          bearing:
            fix.speed !== null && fix.speed >= MOVING_MPS ? fix.heading : null,
          from: pointOf(fix),
        },
      }
    : state;
  const moved = lost ? 0 : movedSince(last, fix);
  const evidence = lost ? 1 : Math.min(1, moved / EVIDENCE_M);
  const course = nextCourse(before.course, fix);
  const spread = Math.hypot(fix.accuracy ?? 0, MAP_ERROR_M);

  const trails = new Map(network.trails.map((trail) => [trail.id, trail]));
  const places = Object.fromEntries(
    network.trails.flatMap((trail) => {
      const previous = before.places[trail.id];
      const place = placeOn(
        trail,
        fix,
        spread,
        course.bearing,
        previous ? { at: previous.at, moved } : null,
      );

      return place ? [[trail.id, place]] : [];
    }),
  );
  const count = Object.keys(before.beliefs).length;
  const weights = Object.entries(before.beliefs).map(([id, belief]) => {
    const cost =
      id === OFF ? OFF_COST : Math.min(MAX_COST, places[id]?.cost ?? MAX_COST);
    const prior =
      belief ** (MEMORY ** evidence) * (1 - SWITCH * evidence) +
      (SWITCH * evidence) / count;

    return [id, prior * Math.exp(-cost * evidence)] as const;
  });
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  const beliefs = Object.fromEntries(
    weights.map(([id, weight]) => [id, weight / total]),
  );
  const decision = decide(before.decision, beliefs, places, trails, spread);

  return {
    fix,
    used: fix,
    beliefs,
    places,
    course,
    facing: nextFacing(before.facing, course.bearing, pointOf(fix)),
    decision,
    way:
      decision.status === 'on'
        ? nextWay(
            before.way,
            decision.trailId,
            wayAlong(course.bearing, places[decision.trailId]),
            moved,
          )
        : null,
  };
};

/** The point this many meters along a trail. */
export const pointAlong = (
  trail: NetworkTrail | undefined,
  at: number,
): LngLat => {
  const line = trail?.line ?? [];
  const [first = [0, 0]] = line;
  const { point } = line.slice(1).reduce<{
    left: number;
    from: LngLat;
    point: LngLat;
  }>(
    ({ left, from, point }, to) => {
      if (left <= 0) return { left, from: to, point };
      const length = distanceMeters(from, to);
      const share = length === 0 ? 1 : Math.min(1, left / length);

      return {
        left: left - length,
        from: to,
        point: [
          from[0] + (to[0] - from[0]) * share,
          from[1] + (to[1] - from[1]) * share,
        ],
      };
    },
    { left: at, from: first, point: first },
  );

  return point;
};

const opposite = (way: Way): Way =>
  way === 'forward' ? 'backward' : 'forward';

/** What can honestly be said about where the truck is right now. */
export const whereabouts = (state: MatchState, now: number): Whereabouts => {
  const { fix, decision, places } = state;
  if (!fix) return { status: 'waiting' };
  if (now - fix.at > MAX_AGE_MS) return { status: 'old', ageMs: now - fix.at };
  if (!usable(fix)) return { status: 'unsure', reason: 'accuracy', maybe: [] };
  if (decision.status === 'off') return { status: 'off' };
  const place = decision.status === 'on' ? places[decision.trailId] : undefined;
  if (decision.status === 'unsure' || !place)
    return {
      status: 'unsure',
      reason: 'close-trails',
      maybe: decision.status === 'unsure' ? decision.maybe : [],
    };
  const way = state.way?.way ?? null;

  return {
    status: 'on',
    trailId: decision.trailId,
    at: place.at,
    way,
    driven: state.way?.driven ?? 0,
    sharing: [
      { trailId: decision.trailId, way },
      ...decision.alongside.map((trailId) => {
        const other = places[trailId];
        const sameWay =
          !other || angleBetween(place.bearing, other.bearing) < 90;

        return { trailId, way: way && (sameWay ? way : opposite(way)) };
      }),
    ],
  };
};

/** Whether the position is fresh and accurate enough to show as where the truck is. */
export const isCurrent = (where: Whereabouts) =>
  where.status !== 'waiting' &&
  where.status !== 'old' &&
  !(where.status === 'unsure' && where.reason === 'accuracy');
