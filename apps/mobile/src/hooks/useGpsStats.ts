import { useSyncExternalStore } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { describeGps } from '@/model/gpsLog';
import { getGpsLog, subscribeToGpsLog } from '@/storage/gpsLogStore';

/** The GPS stats as lines of text. Ages count up even when no position arrives. */
export const useGpsStats = () => {
  const { sharingUntil, recordingId } = useAppState();
  const { log, watching } = useSyncExternalStore(subscribeToGpsLog, getGpsLog);
  const now = useNow(1_000);

  return describeGps(
    log,
    {
      screen: watching > 0,
      sharing: sharingUntil !== null,
      recording: recordingId !== null,
    },
    now,
  );
};
