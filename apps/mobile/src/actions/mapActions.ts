import type { MapUp } from '@/model/driveView';
import type { MapLayers } from '@/model/mapLayers';
import { choose } from '@/model/mapRevisions';
import { resolveTrailStyle, type TrailStyle } from '@/model/trailStyle';
import { needsAccountCheck } from '@/services/api';
import {
  downloadLatestMap,
  downloadMap,
  downloadMapList,
} from '@/services/mapApi';
import { accountActions } from './accountActions';
import { getAccountState } from '@/storage/accountState';
import { getState, setState } from '@/storage/appState';
import {
  getMapState,
  latestEtag,
  removeMap,
  saveMap,
  setKnownMap,
  setLatestMap,
  setMapStatus,
  showMap,
} from '@/storage/mapStore';

export const changeLayers = (changes: Partial<MapLayers>) =>
  setState({ layers: { ...getState().layers, ...changes } });

/** Changes one setting or, given all of them, a whole quick style. */
export const changeTrailStyle = (changes: Partial<TrailStyle>) => {
  const { layers } = getState();

  return changeLayers({
    trailStyle: { ...resolveTrailStyle(layers.trailStyle), ...changes },
  });
};

export const changeSpeedStats = (speedStats: boolean) =>
  setState({ speedStats });

export const changeDemoMode = (demoMode: boolean) => setState({ demoMode });

export const changeMapUp = (mapUp: MapUp) => setState({ mapUp });

/** Gets the latest map, unless this device has it. Shown to those who have not picked another. */
const getLatest = async () => {
  const found = await downloadLatestMap(latestEtag());
  if (found) setLatestMap(saveMap(found.text), found.etag);
};

/** Hears which maps there are. Without an answer, those on this device can still be picked. */
const getList = async () => {
  const found = await downloadMapList().catch(() => null);
  if (!found) return;
  setMapStatus({ offered: found.revisions });
};

/** Runs one download at a time, and says what went wrong in the settings. */
const syncing = async (download: () => Promise<void>) => {
  setMapStatus({ syncing: true });

  try {
    await download();
    setMapStatus({ syncing: false, problem: null });

    return true;
  } catch (error) {
    // The sign-in or approval ended. Asking about the account notices.
    if (needsAccountCheck(error)) accountActions.refresh().catch(console.log);
    setMapStatus({
      syncing: false,
      problem:
        error instanceof Error
          ? error.message
          : 'The map could not be downloaded',
    });

    return false;
  }
};

/**
 * Gets the trail map, or a newer one, if this person may have it. Whatever goes wrong,
 * the maps already on the phone stay.
 */
export const syncMap = async () => {
  const { token, account } = getAccountState();
  if (getMapState().syncing || !token || !account?.access.allowed) return;
  await syncing(async () => {
    // Always the latest, also for someone looking at another, so that it is there without a signal.
    await getLatest();
    await getList();
  });
};

/** Puts one map on this device, without showing it. */
export const downloadRevision = async (id: number) => {
  if (getMapState().syncing)
    throw new Error('Still checking for a newer map. Try again in a moment.');
  await syncing(async () => {
    saveMap(await downloadMap(id));
  });
};

/** Shows one of the maps on this device. */
export const chooseMap = (id: number) => {
  showMap(choose(id, getMapState().latest));
};

export { removeMap, setKnownMap as mapAnnounced };
