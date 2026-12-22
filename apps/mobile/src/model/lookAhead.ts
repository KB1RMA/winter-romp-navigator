/** What is coming up on the trail a truck is on. */
import {
  checkDirection,
  type DirectionCheck,
  type Junction,
  type Network,
  type NetworkTrail,
  type Way,
} from './network.ts';
import { bearingBetween, pointAlong, type Whereabouts } from './trailMatch.ts';

export type Side =
  | 'ahead'
  | 'slight-left'
  | 'left'
  | 'sharp-left'
  | 'slight-right'
  | 'right'
  | 'sharp-right';

export type Turn = {
  side: Side;
  /** Degrees from straight ahead; negative is left. */
  angle: number;
  /** Every name this way goes by, the current trail's first. */
  trails: NetworkTrail[];
  /** Whether the current trail goes this way. */
  stays: boolean;
  direction: DirectionCheck;
};

export type NextJunction = {
  id: string;
  /** Meters. */
  distance: number;
  /** Leftmost first. */
  turns: Turn[];
};

export type Ahead = {
  trail: NetworkTrail;
  /** Other names for this ground. */
  alsoNamed: NetworkTrail[];
  /** `one-way`: settled, but not yet clear which way the truck is driving it. */
  direction: DirectionCheck | 'one-way';
  frozenOnly: boolean;
  junctions: NextJunction[];
  /** Meters to where the trail stops with nothing joining it, if that comes first. */
  end: number | null;
  /** The steepest stretch coming up; negative is downhill. */
  grade: { percent: number; distance: number } | null;
  crossing: { distance: number; mapped: boolean; name: string | null } | null;
};

const JUNCTIONS_SHOWN = 2;
/** A junction this close is the one being driven through. */
const PASSED_M = 5;
/** Driven the wrong way for this long, it is time to warn. */
const SURE_M = 25;
const GRADE_RANGE_M = 200;
const GRADE_SPAN_M = 30;
const CROSSING_RANGE_M = 300;
/** A junction's point on a trail can be this far from the drawn end of it. */
const END_M = 30;
const FEET = 3.28084;

const present = <T>(value: T | null | undefined): value is T =>
  value !== null && value !== undefined;

const sideOf = (angle: number): Side => {
  const size = Math.abs(angle);
  if (size < 25) return 'ahead';
  const hand = angle < 0 ? 'left' : 'right';
  if (size < 60) return `slight-${hand}`;

  return size <= 120 ? hand : `sharp-${hand}`;
};

/** Two ways that both lead ahead are told apart by which is further left. */
const nameSides = (turns: Turn[]): Turn[] => {
  const ahead = turns.filter(({ side }) => side === 'ahead');
  if (ahead.length < 2) return turns;

  return turns.map((turn) => {
    if (turn === ahead[0]) return { ...turn, side: 'slight-left' };

    return turn === ahead.at(-1) ? { ...turn, side: 'slight-right' } : turn;
  });
};

const turnsAt = (
  junction: Junction,
  trail: NetworkTrail,
  at: number,
  way: Way,
  trails: Map<string, NetworkTrail>,
): Turn[] => {
  const forward = way === 'forward';
  const isOwn = (exit: Junction['exits'][number], goes: boolean) =>
    exit.trails.some(
      (own) =>
        own.trailId === trail.id &&
        own.forward === goes &&
        Math.abs(own.at - at) < END_M,
    );
  const back = junction.exits.find((exit) => isOwn(exit, !forward));
  const arriving = back
    ? (back.bearing + 180) % 360
    : bearingBetween(
        pointAlong(trail, Math.max(0, at + (forward ? -20 : 20))),
        pointAlong(trail, at),
      );

  return nameSides(
    junction.exits
      .filter((exit) => exit !== back)
      .map((exit) => {
        const angle = ((exit.bearing - arriving + 540) % 360) - 180;
        const leaving = exit.trails
          .map(({ trailId, forward: goes }) => {
            const found = trails.get(trailId);

            return (
              found && {
                trail: found,
                way: goes ? ('forward' as const) : ('backward' as const),
              }
            );
          })
          .filter(present)
          .toSorted(
            (a, b) =>
              Number(b.trail === trail) - Number(a.trail === trail) ||
              b.trail.length - a.trail.length,
          );

        return {
          side: sideOf(angle),
          angle,
          trails: leaving.map((entry) => entry.trail),
          stays: isOwn(exit, forward),
          direction: checkDirection(leaving),
        };
      })
      .toSorted((a, b) => a.angle - b.angle),
  );
};

const junctionsAhead = (
  network: Network,
  trails: Map<string, NetworkTrail>,
  trail: NetworkTrail,
  at: number,
  way: Way,
) =>
  network.junctions
    .flatMap((junction) =>
      junction.visits
        .filter(({ trailId }) => trailId === trail.id)
        .map((visit) => ({
          junction,
          visit,
          distance: way === 'forward' ? visit.at - at : at - visit.at,
        })),
    )
    .filter(({ distance }) => distance > PASSED_M)
    .toSorted((a, b) => a.distance - b.distance)
    .map(({ junction, visit, distance }) => ({
      id: junction.id,
      distance,
      turns: turnsAt(junction, trail, visit.at, way, trails),
    }))
    // Nothing to decide where the trail only picks up or loses a second name.
    .filter(
      ({ turns }) => turns.length > 1 || turns.some(({ stays }) => !stays),
    );

const gradeAhead = (
  { profile }: NetworkTrail,
  step: number,
  at: number,
  way: Way,
): Ahead['grade'] => {
  if (!profile) return null;
  const sign = way === 'forward' ? 1 : -1;
  const span = Math.round(GRADE_SPAN_M / step);
  const start =
    way === 'forward' ? Math.ceil(at / step) : Math.floor(at / step);

  return Array.from({ length: GRADE_RANGE_M / step - span + 1 }, (_, i) => i)
    .map((i) => {
      const from = profile[start + sign * i];
      const to = profile[start + sign * (i + span)];

      return from === undefined || to === undefined
        ? null
        : {
            percent: Math.round(((to - from) / FEET / (span * step)) * 100),
            distance: i * step,
          };
    })
    .filter(present)
    .reduce<Ahead['grade']>(
      (steepest, next) =>
        !steepest || Math.abs(next.percent) > Math.abs(steepest.percent)
          ? next
          : steepest,
      null,
    );
};

/** Null unless it is known which trail the truck is on. */
export const lookAhead = (
  network: Network,
  where: Whereabouts,
): Ahead | null => {
  if (where.status !== 'on') return null;
  const trails = new Map(network.trails.map((trail) => [trail.id, trail]));
  const trail = trails.get(where.trailId);
  if (!trail) return null;
  const { at, way } = where;
  const sharing = where.sharing
    .map(({ trailId, way: driven }) => {
      const found = trails.get(trailId);

      return found && { trail: found, way: driven };
    })
    .filter(present);
  const about = {
    trail,
    alsoNamed: sharing.map((entry) => entry.trail).filter((x) => x !== trail),
    frozenOnly: sharing.some((entry) => entry.trail.frozenOnly),
  };

  if (way === null) {
    const check = checkDirection(
      sharing.map((entry) => ({ trail: entry.trail, way: 'forward' })),
    );

    return {
      ...about,
      direction: check === 'allowed' || check === 'against' ? 'one-way' : check,
      junctions: [],
      end: null,
      grade: null,
      crossing: null,
    };
  }

  const check = checkDirection(
    sharing.map((entry) => ({ trail: entry.trail, way: entry.way ?? way })),
  );
  const junctions = junctionsAhead(network, trails, trail, at, way);
  const left = Math.max(0, way === 'forward' ? trail.length - at : at);
  const finish = way === 'forward' ? trail.length : 0;
  const joins = network.junctions.some(({ visits }) =>
    visits.some(
      (visit) =>
        visit.trailId === trail.id && Math.abs(visit.at - finish) <= END_M,
    ),
  );
  const [crossing] = trail.crossings
    .map(({ at: spot, ...rest }) => ({
      ...rest,
      distance: way === 'forward' ? spot - at : at - spot,
    }))
    .filter(({ distance }) => distance > 0 && distance <= CROSSING_RANGE_M)
    .toSorted((a, b) => a.distance - b.distance);

  return {
    ...about,
    // The first meters onto a trail may just be crossing it.
    direction: check === 'against' && where.driven < SURE_M ? 'one-way' : check,
    junctions: junctions.slice(0, JUNCTIONS_SHOWN),
    end: junctions.length < JUNCTIONS_SHOWN && !joins ? left : null,
    grade: gradeAhead(trail, network.profileStep, at, way),
    crossing: crossing ?? null,
  };
};
