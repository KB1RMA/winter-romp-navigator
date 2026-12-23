import { type MapLayers, photoYearOf } from '@/model/mapLayers';
import type { ReliefFile } from '@/model/reliefScene';
import { readFile } from './files';

/** One promise per file, so React can suspend on it and the map engine reuses what has arrived. */
const loaded = new Map<ReliefFile, Promise<string>>();

export const loadFile = (name: ReliefFile) => {
  const known = loaded.get(name);
  if (known) return known;
  const loading = readFile(name);
  loaded.set(name, loading);
  // A failure is forgotten, so trying again fetches again.
  loading.catch(() => loaded.delete(name));

  return loading;
};

export const groundFile = (layers: MapLayers): ReliefFile =>
  layers.ground === 'terrain' ? 'terrain' : `photo-${photoYearOf(layers)}`;

let starting: Promise<unknown> | null = null;

/** Everything the map draws first. The same promise every time, unless it failed. */
export const loadMapFiles = (layers: MapLayers) => {
  if (starting) return starting;
  const names: ReliefFile[] = [
    'worker',
    'heights',
    'photo-wide',
    groundFile(layers),
    'glyphs/0-255',
    'one-way',
  ];
  starting = Promise.all(names.map(loadFile));
  starting.catch(() => {
    starting = null;
  });

  return starting;
};
