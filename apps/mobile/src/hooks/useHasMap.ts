import { useSyncExternalStore } from 'react';
import { getMapData, subscribeToMap } from '@/storage/mapStore';

/** Whether the trail map is on this device. */
export const useHasMap = () =>
  useSyncExternalStore(subscribeToMap, getMapData).builtAt !== null;
