import { MapPack } from '@romp/shared';
import { use } from 'react';
import { type MapData, toMapData } from '@/model/mapData';
import { photoBounds } from '@/model/trailMap';
import { ApiError, call } from './api';

const download = async (): Promise<{ pack: MapPack; data: MapData }> => {
  const found = MapPack.safeParse(await call<unknown>('GET', '/map'));
  if (!found.success)
    throw new ApiError('This page cannot read the new map. Reload it.', 200);

  return { pack: found.data, data: toMapData(found.data, photoBounds) };
};

let loading: ReturnType<typeof download> | null = null;

/**
 * The published trail map, the same one the phone apps download. See docs/map-pack.md.
 * The same promise every time, even if it failed: reloading the page tries again.
 */
export const loadMap = () => {
  loading ??= download();

  return loading;
};

let settling: Promise<MapData | null> | null = null;

/** For what can do without the map: null if it did not load. */
export const loadMapIfAny = () => {
  settling ??= loadMap().then(
    ({ data }) => data,
    () => null,
  );

  return settling;
};

/** Suspends until the map is here. */
export const useMapData = () => use(loadMap()).data;
