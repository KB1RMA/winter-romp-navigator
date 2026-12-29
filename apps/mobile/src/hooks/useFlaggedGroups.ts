import type { FlaggedGroup } from '@romp/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/services/api';

/** Groups whose name or tag people reported. */
export const useFlaggedGroups = (token: string) => {
  // Null until loaded, or if that failed.
  const [groups, setGroups] = useState<FlaggedGroup[] | null>(null);
  useEffect(() => {
    api.flaggedGroups(token).then(setGroups).catch(console.warn);
  }, [token]);

  const refresh = useCallback(async () => {
    setGroups(await api.flaggedGroups(token));
  }, [token]);

  return { groups, refresh };
};
