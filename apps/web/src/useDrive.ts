import { useEffect, useReducer, useState } from 'react';
import { lookAhead } from '@/model/lookAhead';
import { isAway } from '@/model/practice';
import { clock } from '@/model/steadyClock';
import {
  type Fix,
  isCurrent,
  matchFix,
  type MatchState,
  startMatching,
  whereabouts,
} from '@/model/trailMatch';
import { watchPosition } from './location';
import { useMapData } from './mapData';
import { useNow } from './useResource';

/** Follows this device along the trails while the view is open, by the same rules as the phone app. */
export const useDrive = () => {
  const { network } = useMapData();
  const [match, take] = useReducer(
    (state: MatchState, fix: Fix) => matchFix(network, state, fix),
    network,
    startMatching,
  );
  const [problem, setProblem] = useState<string | null>(null);
  // Ticks on its own, so a lost signal shows even though no position arrives.
  const now = useNow(1_000, clock.now);

  useEffect(
    () =>
      watchPosition((fix) => {
        setProblem(null);
        take(fix);
      }, setProblem),
    [],
  );

  const { fix } = match;
  const where = whereabouts(match, now);

  return {
    fix,
    /** The way the truck points, or null until it has moved. */
    course: match.facing.bearing,
    where,
    ahead: lookAhead(network, where),
    current: isCurrent(where),
    // A passing failure says nothing while the last position is still good.
    problem:
      where.status === 'waiting' || where.status === 'old' ? problem : null,
    /** Too far from every trail to follow on this map. */
    away: fix !== null && isAway(network, [fix.lon, fix.lat]),
  };
};
