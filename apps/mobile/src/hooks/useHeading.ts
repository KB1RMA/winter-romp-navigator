import { useFocusEffect } from 'expo-router';
import { useCallback, useReducer } from 'react';
import { useNow } from '@/hooks/useNow';
import {
  type Fix,
  matchFix,
  startMatching,
  whereabouts,
} from '@/model/trailMatch';
import { trailNetwork } from '@/model/trailNetwork';
import { watchPosition } from '@/services/location';

/**
 * Which way the truck points, for the compass on maps that do not follow it along the trails. Turn it on only once
 * location is allowed, so that opening a map never asks for it.
 */
export const useHeading = (enabled: boolean) => {
  const [match, addFix] = useReducer(
    (state: ReturnType<typeof startMatching>, fix: Fix) =>
      matchFix(trailNetwork, state, fix),
    trailNetwork,
    startMatching,
  );
  const now = useNow(1_000);

  // Screens stay open underneath others, and GPS costs battery.
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;

      return watchPosition(addFix, () => undefined);
    }, [enabled]),
  );

  const where = whereabouts(match, now);

  return {
    fix: match.fix,
    where,
    /** Null until the truck has moved. */
    course: match.facing.bearing,
    /** False once the position is too old or inaccurate to trust the heading. */
    current:
      where.status !== 'waiting' &&
      where.status !== 'old' &&
      !(where.status === 'unsure' && where.reason === 'accuracy'),
  };
};
