import type { MapUp } from '@/model/driveView';
import type { MapLayers } from '@/model/mapLayers';
import { resolveTrailStyle, type TrailStyle } from '@/model/trailStyle';
import { getState, setState } from '@/storage/appState';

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
