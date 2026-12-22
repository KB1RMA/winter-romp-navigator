import type { MapUp } from '@/model/driveView';
import type { MapLayers } from '@/model/mapLayers';
import { getState, setState } from '@/storage/appState';

export const changeLayers = (changes: Partial<MapLayers>) =>
  setState({ layers: { ...getState().layers, ...changes } });

export const changeMapUp = (mapUp: MapUp) => setState({ mapUp });
