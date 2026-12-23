import { type ReactNode, useMemo, useState } from 'react';
import type { MapLayers } from '@/model/mapLayers';
import { DEFAULT_HILL_SCALE, type HillScale } from '@/model/reliefScene';
import { loadLayers, saveLayers } from './storedLayers';
import { ViewStateContext } from './viewState';

export const ViewStateProvider = ({ children }: { children: ReactNode }) => {
  const [layers, setLayers] = useState(loadLayers);
  const [hillScale, setHillScale] = useState<HillScale>(DEFAULT_HILL_SCALE);

  // Memoized because the React Compiler, which the phone app relies on for this, is not on here.
  const state = useMemo(
    () => ({
      layers,
      hillScale,
      changeHills: setHillScale,
      changeLayers: (changes: Partial<MapLayers>) => {
        const next = { ...layers, ...changes };
        saveLayers(next);
        setLayers(next);
      },
    }),
    [layers, hillScale],
  );

  return <ViewStateContext value={state}>{children}</ViewStateContext>;
};
