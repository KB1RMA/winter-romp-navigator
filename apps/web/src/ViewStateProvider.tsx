import { type ReactNode, useMemo, useState } from 'react';
import type { MapLayers } from '@/model/mapLayers';
import type { LngLat } from '@/model/geo';
import {
  DEFAULT_HILL_SCALE,
  type HillScale,
  type ReliefTruck,
} from '@/model/reliefScene';
import { loadLayers, saveLayers } from './storedLayers';
import {
  type DriveOnMap,
  type Locating,
  type Mark,
  ViewStateContext,
} from './viewState';

export const ViewStateProvider = ({ children }: { children: ReactNode }) => {
  const [layers, setLayers] = useState(loadLayers);
  const [hillScale, setHillScale] = useState<HillScale>(DEFAULT_HILL_SCALE);

  const [marks, setMarks] = useState<Mark[]>([]);
  const [drive, setDrive] = useState<DriveOnMap | null>(null);
  const [fits, setFits] = useState(0);
  const [locating, setLocating] = useState<Locating>('off');
  const [me, setMe] = useState<ReliefTruck | null>(null);
  const [foundAt, setFoundAt] = useState<LngLat | null>(null);

  // Memoized because the React Compiler, which the phone app relies on for this, is not on here.
  const state = useMemo(
    () => ({
      layers,
      hillScale,
      marks,
      showMarks: setMarks,
      drive,
      showDrive: setDrive,
      locating,
      toggleLocating: () => {
        setLocating((before) => (before === 'off' ? 'finding' : 'off'));
      },
      me,
      showMe: setMe,
      foundAt,
      foundMe: (at: LngLat) => {
        setLocating('on');
        setFoundAt(at);
      },
      fits,
      showAll: () => {
        setFits((count) => count + 1);
      },
      changeHills: setHillScale,
      changeLayers: (changes: Partial<MapLayers>) => {
        const next = { ...layers, ...changes };
        saveLayers(next);
        setLayers(next);
      },
    }),
    [layers, hillScale, marks, drive, fits, locating, me, foundAt],
  );

  return <ViewStateContext value={state}>{children}</ViewStateContext>;
};
