import { useEffect, useSyncExternalStore } from 'react';
import { syncMap } from '@/actions/mapActions';
import {
  getMapData,
  getMapState,
  setMapStatus,
  subscribeToMap,
} from '@/storage/mapStore';
import { useAccount } from './useAccount';
import { useForeground } from './useForeground';
import { useHasMap } from './useHasMap';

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

/** Whether they chose to get the map later. Forgotten when the app closes, so it asks again. */
export const useMapLater = () => ({
  later: useSyncExternalStore(subscribeToMap, getMapState).later,
  putOff: () => {
    setMapStatus({ later: true });
  },
});

/** Looks for a newer map when the app is opened. The first one is theirs to ask for: see GetMap. */
export const useMapSync = () => {
  const { allowed } = useAccount();
  const hasMap = useHasMap();
  const foreground = useForeground();
  useEffect(() => {
    if (allowed && hasMap && foreground) void syncMap();
  }, [allowed, hasMap, foreground]);
};
