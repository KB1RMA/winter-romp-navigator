import { useEffect, useReducer, useState } from 'react';
import { useMapData } from '@/hooks/useMapData';
import { useNow } from '@/hooks/useNow';
import { lookAhead } from '@/model/lookAhead';
import {
  describePractice,
  drivePractice,
  FASTER,
  isAway,
  type Practice,
  practiceFix,
  practiceTrucks,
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
import type { Network } from '@/model/network';
import { watchPosition } from '@/services/location';

const TICK_MS = 1_000;

type State = {
  network: Network;
  match: MatchState;
  practice: Practice | null;
};
type Action =
  | { type: 'new-map'; network: Network; practiceTrailId: string | null }
  | { type: 'position'; fix: Fix }
  | { type: 'practice-tick'; at: number }
  | { type: 'practice-turn' }
  | { type: 'practice-signal' }
  | { type: 'practice-speed' };

/** A new map starts over: what was believed was about other lines. */
const starting = (network: Network, trailId: string | null): State => ({
  network,
  match: startMatching(network),
  practice: trailId === null ? null : startPractice(network, trailId),
});

const reduce = (state: State, action: Action): State => {
  if (action.type === 'new-map')
    return starting(action.network, action.practiceTrailId);
  const { network, match, practice } = state;
  if (action.type === 'position')
    return { ...state, match: matchFix(network, match, action.fix) };
  if (!practice) return state;
  if (action.type === 'practice-turn')
    return { ...state, practice: turnAround(practice) };
  if (action.type === 'practice-signal')
    return { ...state, practice: { ...practice, signal: !practice.signal } };
  if (action.type === 'practice-speed')
    return { ...state, practice: { ...practice, faster: !practice.faster } };
  // One step is one second, so going faster takes more of them.
  const moved = Array.from({
    length: practice.faster ? FASTER : 1,
  }).reduce<Practice>((truck) => drivePractice(network, truck), practice);
  const fix = moved.signal ? practiceFix(network, moved, action.at) : null;

  return {
    network,
    practice: moved,
    match: fix ? matchFix(network, match, fix) : match,
  };
};

/**
 * Follows this device along the trails for as long as the screen is open.
 *
 * With `practiceTrailId` it follows a made-up truck instead and never asks for the real position.
 */
export const useDrive = (practiceTrailId: string | null) => {
  const { network } = useMapData();
  const [state, dispatch] = useReducer(reduce, practiceTrailId, (trailId) =>
    starting(network, trailId),
  );
  if (state.network !== network)
    dispatch({ type: 'new-map', network, practiceTrailId });
  const { match, practice } = state;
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
  const ahead = lookAhead(state.network, where);

  return {
    fix,
    /** The way the truck points, or null until it has moved. */
    course: match.facing.bearing,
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
        (fix !== null && isAway(state.network, [fix.lon, fix.lat]))),
    practice: practice && {
      ...describePractice(practice),
      trucks: practiceTrucks(state.network, practice),
      signal: practice.signal,
      faster: practice.faster,
      toggleSpeed: () => {
        dispatch({ type: 'practice-speed' });
      },
      turnAround: () => {
        dispatch({ type: 'practice-turn' });
      },
      toggleSignal: () => {
        dispatch({ type: 'practice-signal' });
      },
    },
  };
};
