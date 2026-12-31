import { useEffect, useSyncExternalStore } from 'react';
import { syncCloseUp } from '@/actions/closeUpActions';
import { syncMap } from '@/actions/mapActions';
import {
  allMaps,
  isOldMap,
  mapToAnnounce,
  mayRemove,
  mapToShow,
} from '@/model/mapRevisions';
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

/** Which map is shown, and which others there are. */
export const useMapRevisions = () => {
  const state = useSyncExternalStore(subscribeToMap, getMapState);
  const shown = mapToShow(state);
  const announce = mapToAnnounce(state);
  const maps = allMaps(state, state.offered).map((map) => ({
    ...map,
    isShown: map.id === shown,
    isRemovable: mayRemove(map.id, state),
  }));

  return {
    shown: maps.find(({ isShown }) => isShown) ?? null,
    isOld: isOldMap(state),
    maps,
    /** A new map that they have not heard of. */
    announced: maps.find(({ id }) => id === announce) ?? null,
  };
};

/** Whether they chose to get the map later. Forgotten when the app closes, so it asks again. */
export const useMapLater = () => ({
  later: useSyncExternalStore(subscribeToMap, getMapState).later,
  putOff: () => {
    setMapStatus({ later: true });
  },
});

/** Looks for a newer map when the app is opened, and then for the drone close-up, so that the trails never wait. The first one is theirs to ask for: see GetMap. */
export const useMapSync = () => {
  const { allowed } = useAccount();
  const hasMap = useHasMap();
  const foreground = useForeground();
  useEffect(() => {
    if (allowed && hasMap && foreground) void syncMap().then(syncCloseUp);
  }, [allowed, hasMap, foreground]);
};
