import { MapPack } from '@romp/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { type MapData, toMapData } from '@/model/mapData';
import { photoBounds } from '@/model/trailMap';

// In documents, not the cache: the system empties that when space runs short, maybe out on a trail.
const directory = new Directory(Paths.document, 'map');
const packFile = new File(directory, 'map-v1.json');
const metaFile = new File(directory, 'meta.json');

export type MapState = {
  data: MapData;
  /** The server's name for this version, to ask for anything newer. */
  etag: string | null;
  syncing: boolean;
  /** Why the last try at getting a map failed. */
  problem: string | null;
  /** They chose to get the map later. Not saved, so the next launch asks again. */
  later: boolean;
};

/** Losing this only means downloading the same map again. */
const readEtag = () => {
  try {
    return metaFile.exists
      ? (JSON.parse(metaFile.textSync()) as { etag: string | null }).etag
      : null;
  } catch (error) {
    console.warn('Could not read which map is saved', error);

    return null;
  }
};

const load = (): Pick<MapState, 'data' | 'etag'> => {
  try {
    if (packFile.exists) {
      // Checked before it was saved.
      const data = toMapData(
        JSON.parse(packFile.textSync()) as MapPack,
        photoBounds,
      );

      return { data, etag: readEtag() };
    }
  } catch (error) {
    console.warn('Could not read the saved map', error);
  }

  return { data: toMapData(null, photoBounds), etag: null };
};

// Read at once, so that nothing, the background location task included, ever starts without it.
let state: MapState = {
  ...load(),
  syncing: false,
  problem: null,
  later: false,
};
const listeners = new Set<() => void>();

const setState = (changes: Partial<MapState>) => {
  state = { ...state, ...changes };
  listeners.forEach((listener) => {
    listener();
  });
};

export const getMapState = () => state;
export const getMapData = () => state.data;

export const subscribeToMap = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const setMapStatus = (
  status: Partial<Pick<MapState, 'syncing' | 'problem' | 'later'>>,
) => {
  setState(status);
};

/** The saved pack as base64, for the 3D view. Empty without one. */
export const readSavedMap = async () =>
  packFile.exists ? packFile.base64() : '';

/** Takes the place of the map on this phone, but only once all of it is written. */
export const saveMap = (text: string, etag: string | null) => {
  const pack = MapPack.safeParse(JSON.parse(text));
  if (!pack.success)
    throw new Error(
      'This version of the app cannot read the new map. Update the app.',
    );
  const data = toMapData(pack.data, photoBounds);
  directory.create({ intermediates: true, idempotent: true });
  const arriving = new File(directory, 'download.json');
  arriving.create({ overwrite: true });
  arriving.writeSync(text);
  // Gone first, so that it can never name a version other than the one saved.
  if (metaFile.exists) metaFile.delete();
  arriving.moveSync(packFile, { overwrite: true });
  metaFile.create({ overwrite: true });
  metaFile.writeSync(JSON.stringify({ etag }));
  setState({ data, etag });
};
