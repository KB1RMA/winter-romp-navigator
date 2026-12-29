import type { MapUp } from '@/model/driveView';
import type { MapLayers } from '@/model/mapLayers';
import { resolveTrailStyle, type TrailStyle } from '@/model/trailStyle';
import { needsAccountCheck } from '@/services/api';
import { downloadMap } from '@/services/mapApi';
import { accountActions } from './accountActions';
import { getAccountState } from '@/storage/accountState';
import { getState, setState } from '@/storage/appState';
import { getMapState, saveMap, setMapStatus } from '@/storage/mapStore';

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

/**
 * Gets the trail map, or a newer one, if this person may have it. Whatever goes wrong,
 * the map already on the phone stays.
 */
export const syncMap = async () => {
  const { syncing, etag } = getMapState();
  const { token, account } = getAccountState();
  if (syncing || !token || !account?.access.allowed) return;
  setMapStatus({ syncing: true });

  try {
    const found = await downloadMap(etag);
    if (found) saveMap(found.text, found.etag);
    setMapStatus({ syncing: false, problem: null });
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
  }
};
