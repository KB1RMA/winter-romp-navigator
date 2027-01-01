import { type MapLayers, photoYearOf } from '@/model/mapLayers';
import type { ReliefFile } from '@/model/reliefScene';
import { readFile } from './files';

/**
 * One promise per file, so React can suspend on it and the map engine reuses what has arrived.
 * A failure is kept too. React asks again after one, and a new promise would load forever and never show it.
 */
const loaded = new Map<ReliefFile, ReturnType<typeof readFile>>();

export const loadFile = (name: ReliefFile) => {
  const known = loaded.get(name);
  if (known) return known;
  const loading = readFile(name);
  loaded.set(name, loading);

  return loading;
};

export const groundFile = (layers: MapLayers): ReliefFile =>
  layers.ground === 'terrain' ? 'terrain' : `photo-${photoYearOf(layers)}`;

let starting: Promise<unknown> | null = null;

/** Everything the map draws first. The same promise every time, even if it failed: reloading the page tries again. */
export const loadMapFiles = (layers: MapLayers) => {
  if (starting) return starting;
  const names: ReliefFile[] = [
    'map',
    'worker',
    'heights',
    'photo-wide',
    groundFile(layers),
    'glyphs/0-255',
    'one-way',
  ];
  starting = Promise.all(names.map(loadFile));

  return starting;
};
