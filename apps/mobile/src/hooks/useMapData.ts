import { useEffect, useSyncExternalStore } from 'react';
import { syncMap } from '@/actions/mapActions';
import { getMapData, getMapState, subscribeToMap } from '@/storage/mapStore';
import { useAccount } from './useAccount';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';

/** The trail map on this phone. Empty, with a null `builtAt`, until it is downloaded. */
export const useMapData = () =>
  useSyncExternalStore(subscribeToMap, getMapData);

/** How getting the map is going. */
export const useMapStatus = () => {
  const { syncing, problem } = useSyncExternalStore(
    subscribeToMap,
    getMapState,
  );

  return { syncing, problem };
};

/** Looks for a newer map when the app is opened, and as soon as this person may have one. */
export const useMapSync = () => {
  const { eventCode } = useAppState();
  const { signedIn } = useAccount();
  const foreground = useForeground();
  useEffect(() => {
    if (eventCode && signedIn && foreground) void syncMap();
  }, [eventCode, signedIn, foreground]);
};
