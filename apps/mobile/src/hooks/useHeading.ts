import { useFocusEffect } from 'expo-router';
import { useCallback, useReducer } from 'react';
import { useMapData } from '@/hooks/useMapData';
import { useNow } from '@/hooks/useNow';
import type { Network } from '@/model/network';
import { clock } from '@/model/steadyClock';
import {
  type Fix,
  matchFix,
  startMatching,
  whereabouts,
} from '@/model/trailMatch';
import { watchPosition } from '@/services/location';

type Heading = { network: Network; match: ReturnType<typeof startMatching> };

/** A new map starts the matching again: what was believed was about other lines. */
const starting = (network: Network): Heading => ({
  network,
  match: startMatching(network),
});

const reduce = (
  state: Heading,
  action: { fix: Fix } | { network: Network },
): Heading =>
  'network' in action
    ? starting(action.network)
    : { ...state, match: matchFix(state.network, state.match, action.fix) };

/**
 * Which way the truck points, for the compass on maps that do not follow it along the trails. Turn it on only once
 * location is allowed, so that opening a map never asks for it.
 */
export const useHeading = (enabled: boolean) => {
  const { network } = useMapData();
  const [state, dispatch] = useReducer(reduce, network, starting);
  if (state.network !== network) dispatch({ network });
  const { match } = state;
  const now = useNow(1_000, clock.now);

  // Screens stay open underneath others, and GPS costs battery.
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;

      return watchPosition(
        (fix) => {
          dispatch({ fix });
        },
        () => undefined,
      );
    }, [enabled]),
  );

  const where = whereabouts(match, now);

  return {
    fix: match.fix,
    /** Null until the truck has moved. */
    course: match.facing.bearing,
    /** False once the position is too old or inaccurate to trust the heading. */
    current:
      where.status !== 'waiting' &&
      where.status !== 'old' &&
      !(where.status === 'unsure' && where.reason === 'accuracy'),
  };
};
