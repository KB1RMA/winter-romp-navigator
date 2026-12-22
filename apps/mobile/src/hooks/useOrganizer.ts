import type { OrganizerStats } from '@romp/shared';
import { useEffect, useState } from 'react';
import { api } from '@/services/api';
import {
  deleteOrganizerKey,
  loadOrganizerKey,
  saveOrganizerKey,
} from '@/storage/organizerKey';

const STATS_INTERVAL_MS = 15_000;

export const useOrganizer = () => {
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    loadOrganizerKey().then(setKey).catch(console.warn);
  }, []);

  return {
    key,
    unlock: async (entered: string) => {
      await api.organizerStats(entered);
      await saveOrganizerKey(entered);
      setKey(entered);
    },
    lock: async () => {
      await deleteOrganizerKey();
      setKey(null);
    },
    announce: api.announce,
  };
};

export const useOrganizerStats = (key: string) => {
  const [stats, setStats] = useState<OrganizerStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => {
      api
        .organizerStats(key)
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
  }, [key]);

  return { stats, failed };
};
