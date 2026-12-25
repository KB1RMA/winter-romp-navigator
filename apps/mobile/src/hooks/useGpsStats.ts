import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { useForeground } from '@/hooks/useForeground';
import { useNow } from '@/hooks/useNow';
import { describePlace } from '@/model/driveText';
import { describeGps, type Precision } from '@/model/gpsStats';
import type { Whereabouts } from '@/model/trailMatch';
import { trailNetwork } from '@/model/trailNetwork';
import { readPrecision } from '@/services/location';
import { getGpsStats, subscribeToGpsStats } from '@/storage/gpsLog';

/** What the phone reports about its position, as lines of text, updated every second. */
export const useGpsStats = (where: Whereabouts) => {
  const stats = useSyncExternalStore(subscribeToGpsStats, getGpsStats);
  const { sharingUntil } = useAppState();
  const now = useNow(1_000);
  const foreground = useForeground();
  const [precision, setPrecision] = useState<Precision | null>(null);
  const located = stats.fixes.length > 0;

  // It can change in the phone's settings, or when the app asks for it.
  useEffect(() => {
    if (foreground) readPrecision().then(setPrecision, console.warn);
  }, [foreground, located]);

  return describeGps(stats, {
    now,
    precision,
    sharing: sharingUntil !== null,
    place: describePlace(trailNetwork, where),
  });
};
