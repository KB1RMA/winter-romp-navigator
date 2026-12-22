import type { NearbyGroup } from '@romp/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/services/api';
import { findNearbyFix } from '@/services/location';

type Result = { groups: NearbyGroup[]; error: string | null };

const look = (): Promise<Result> =>
  findNearbyFix()
    .then(api.nearbyGroups)
    .then((groups) => ({ groups, error: null }))
    .catch((error: unknown) => ({
      groups: [],
      error: error instanceof Error ? error.message : 'Something went wrong',
    }));

/** Groups close by that let people ask to join. Looks once by itself, then when asked. */
export const useNearbyGroups = () => {
  // Null while looking.
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    void look().then(setResult);
  }, []);

  const lookAgain = useCallback(async () => {
    setResult(null);
    setResult(await look());
  }, []);

  return { result, lookAgain };
};
