import { createContext, use } from 'react';
import type { MapLayers } from '@/model/mapLayers';
import type { HillScale } from '@/model/reliefScene';

/** How the map is drawn. Shared by the map and the layers view, and not part of the address. */
export type ViewState = {
  layers: MapLayers;
  hillScale: HillScale;
  changeLayers: (changes: Partial<MapLayers>) => void;
  changeHills: (scale: HillScale) => void;
};

export const ViewStateContext = createContext<ViewState | null>(null);

export const useViewState = () => {
  const state = use(ViewStateContext);
  if (!state) throw new Error('No map view state');

  return state;
};
