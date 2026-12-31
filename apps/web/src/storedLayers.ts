import { defaultLayers, type MapLayers } from '@/model/mapLayers';

const KEY = 'romp.layers';

/** A browser has the room for the hills, so it starts in 3D. */
const webDefaults: MapLayers = {
  ...defaultLayers,
  threeD: true,
};

/** What this browser last showed. */
export const loadLayers = (): MapLayers => {
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) ?? '{}',
    ) as Partial<MapLayers>;

    return { ...webDefaults, ...saved };
  } catch {
    return webDefaults;
  }
};

export const saveLayers = (layers: MapLayers) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(layers));
  } catch {
    // Private windows may refuse. The choice then lasts until the page closes.
  }
};
