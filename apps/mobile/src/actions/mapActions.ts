import type { MapLayers } from '@/model/mapLayers';
import { getState, setState } from '@/storage/appState';

export const changeLayers = (changes: Partial<MapLayers>) =>
  setState({ layers: { ...getState().layers, ...changes } });
