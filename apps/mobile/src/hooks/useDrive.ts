import { useEffect, useReducer, useState } from 'react';
import { useNow } from '@/hooks/useNow';
import { lookAhead } from '@/model/lookAhead';
import {
  drivePractice,
  isAway,
  type Practice,
  practiceFix,
  startPractice,
  turnAround,
} from '@/model/practice';
import {
  type Fix,
  matchFix,
  type MatchState,
  startMatching,
  whereabouts,
} from '@/model/trailMatch';
import { trailNetwork } from '@/model/trailNetwork';
import { watchPosition } from '@/services/location';

const TICK_MS = 1_000;

type State = { match: MatchState; practice: Practice | null };
type Action =
  | { type: 'position'; fix: Fix }
  | { type: 'practice-tick'; at: number }
  | { type: 'practice-turn' }
  | { type: 'practice-signal' };

const reduce = (state: State, action: Action): State => {
  const { match, practice } = state;
  if (action.type === 'position')
    return { ...state, match: matchFix(trailNetwork, match, action.fix) };
  if (!practice) return state;
  if (action.type === 'practice-turn')
    return { ...state, practice: turnAround(practice) };
  if (action.type === 'practice-signal')
    return { ...state, practice: { ...practice, signal: !practice.signal } };
  const moved = drivePractice(trailNetwork, practice, TICK_MS / 1000);

  return {
    practice: moved,
    match: moved.signal
      ? matchFix(
          trailNetwork,
          match,
          practiceFix(trailNetwork, moved, action.at),
        )
      : match,
  };
};

/**
 * Follows this device along the trails for as long as the screen is open.
 *
 * With `practiceTrailId` it follows a made-up truck instead and never asks for the real position.
 */
export const useDrive = (practiceTrailId: string | null) => {
  const [{ match, practice }, dispatch] = useReducer(
    reduce,
    practiceTrailId,
    (trailId): State => ({
      match: startMatching(trailNetwork),
      practice: trailId === null ? null : startPractice(trailNetwork, trailId),
    }),
  );
  const [problem, setProblem] = useState<string | null>(null);
  // Ticks on its own, so a lost signal shows even though no position arrives.
  const now = useNow(TICK_MS);
  const practicing = practiceTrailId !== null;

  useEffect(() => {
    if (practicing) {
      const timer = setInterval(() => {
        dispatch({ type: 'practice-tick', at: Date.now() });
      }, TICK_MS);

      return () => {
        clearInterval(timer);
      };
    }

    return watchPosition(
      (fix) => {
        dispatch({ type: 'position', fix });
      },
      (error) => {
        setProblem(error.message);
      },
    );
  }, [practicing]);

  const { fix } = match;
  const where = whereabouts(match, now);
  const ahead = lookAhead(trailNetwork, where);

  return {
    fix,
    /** The way the truck last moved, or null until it has. */
    course: match.course.bearing,
    where,
    ahead,
    /** Whether the position is fresh and accurate enough to show as where the truck is. */
    current:
      where.status !== 'waiting' &&
      where.status !== 'old' &&
      !(where.status === 'unsure' && where.reason === 'accuracy'),
    problem,
    /** Nowhere near the trails, or no location at all: a good time to offer a practice drive. */
    away:
      !practicing &&
      (problem !== null ||
        (fix !== null && isAway(trailNetwork, [fix.lon, fix.lat]))),
    practice: practice && {
      finished: practice.finished,
      signal: practice.signal,
      turnAround: () => {
        dispatch({ type: 'practice-turn' });
      },
      toggleSignal: () => {
        dispatch({ type: 'practice-signal' });
      },
    },
  };
};
