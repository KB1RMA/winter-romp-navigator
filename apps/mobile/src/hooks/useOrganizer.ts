import type { OrganizerStats, Permission } from '@romp/shared';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '@/services/api';
import { getAccountState, subscribeToAccount } from '@/storage/accountState';

const STATS_INTERVAL_MS = 15_000;

/** What this account's role lets it do. The token is null unless it may do something. */
export const useOrganizer = () => {
  const { token, account } = useSyncExternalStore(
    subscribeToAccount,
    getAccountState,
  );
  const permissions = token ? (account?.permissions ?? []) : [];

  return {
    token: permissions.length > 0 ? token : null,
    can: (permission: Permission) => permissions.includes(permission),
    announce: api.announce,
  };
};

export const useOrganizerStats = (token: string) => {
  const [stats, setStats] = useState<OrganizerStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => {
      api
        .organizerStats(token)
        .then((next) => {
          setStats(next);
          setFailed(false);
        })
        .catch(() => {
          setFailed(true);
        });
    };

    load();
    const timer = setInterval(load, STATS_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [token]);

  return { stats, failed };
};
