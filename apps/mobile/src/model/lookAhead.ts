/** What is coming up on the trail a truck is on. */
import { type Height, heightsAlong, heightsFrom, hillsOf } from './hills.ts';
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
  /** Along the trail's line or against it. Null until the truck has moved, so nothing ahead is known. */
  way: Way | null;
  frozenOnly: boolean;
  junctions: NextJunction[];
  /** Meters to where the trail stops with nothing joining it, if that comes first. */
  end: number | null;
  /** The next steep stretch, or the one the truck is on; negative is downhill. */
  hill: { percent: number; distance: number; length: number } | null;
  /** The ground ahead on this trail, from the truck. Null when unknown, which is not the same as flat. */
  heights: Height[] | null;
};

const JUNCTIONS_SHOWN = 2;
/** A junction this close is the one being driven through. */
const PASSED_M = 5;
/** Driven the wrong way for this long, it is time to warn. */
const SURE_M = 25;
const HILL_RANGE_M = 300;
/** With less of a hill to go than this, there is nothing left to warn about. */
const HILL_LEFT_M = 10;
/** A quarter mile, a few minutes at the pace of these trails. */
export const STRIP_M = 402;
/** A junction's point on a trail can be this far from the drawn end of it. */
const END_M = 30;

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
          .sort(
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
      .sort((a, b) => a.angle - b.angle),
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
    .sort((a, b) => a.distance - b.distance)
    .map(({ junction, visit, distance }) => ({
      id: junction.id,
      distance,
      turns: turnsAt(junction, trail, visit.at, way, trails),
    }))
    // Nothing to decide where the trail only picks up or loses a second name.
    .filter(
      ({ turns }) => turns.length > 1 || turns.some(({ stays }) => !stays),
    );

/** The ground ahead on the current trail only: nobody knows which way the driver will turn. */
const groundAhead = (
  trail: NetworkTrail,
  step: number,
  at: number,
  way: Way,
): Pick<Ahead, 'hill' | 'heights'> => {
  const heights = heightsAlong(trail, step, way);
  if (!heights) return { hill: null, heights: null };
  const here = way === 'forward' ? at : trail.length - at;
  // Found on the whole trail, so a hill the truck is already on still counts.
  const hill = hillsOf(heights).find(
    ({ from, to }) => to - here > HILL_LEFT_M && from - here <= HILL_RANGE_M,
  );

  return {
    hill: hill
      ? {
          distance: Math.max(0, hill.from - here),
          length: hill.to - Math.max(here, hill.from),
          percent: hill.percent,
        }
      : null,
    heights: heightsFrom(heights, here, STRIP_M),
  };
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
    way,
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
      hill: null,
      heights: null,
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

  return {
    ...about,
    // The first meters onto a trail may just be crossing it.
    direction: check === 'against' && where.driven < SURE_M ? 'one-way' : check,
    junctions: junctions.slice(0, JUNCTIONS_SHOWN),
    end: junctions.length < JUNCTIONS_SHOWN && !joins ? left : null,
    ...groundAhead(trail, network.profileStep, at, way),
  };
};
