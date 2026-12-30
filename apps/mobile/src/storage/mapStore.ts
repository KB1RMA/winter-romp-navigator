import { MapPack, type MapRevision, mapRevisionOf } from '@romp/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { type MapData, toMapData } from '@/model/mapData';
import {
  choose,
  knownBefore,
  type MapChoice,
  mapToShow,
  mayRemove,
} from '@/model/mapRevisions';
import { photoBounds } from '@/model/trailMap';

// In documents, not the cache: the system empties that when space runs short, maybe out on a trail.
const directory = new Directory(Paths.document, 'map');
const indexFile = new File(directory, 'maps.json');
const fileOf = (id: number) => new File(directory, `map-${String(id)}.json`);

/** What is remembered about the maps, beside the maps themselves. */
type Index = MapChoice & {
  /** The server's name for the latest map, to ask for anything newer. */
  etag: string | null;
  /** The newest map they know of, so that a newer one is announced once. */
  known: number | null;
};

export type MapState = Index & {
  data: MapData;
  /** Those that can be downloaded, as last heard since the app opened. */
  offered: MapRevision[];
  syncing: boolean;
  /** Why the last try at getting a map failed. */
  problem: string | null;
  /** They chose to get the map later. Not saved, so the next launch asks again. */
  later: boolean;
};

const writeWhole = (file: File, text: string) => {
  const arriving = new File(directory, 'arriving.json');
  arriving.create({ overwrite: true });
  arriving.writeSync(text);
  arriving.moveSync(file, { overwrite: true });
};

const writeIndex = ({ chosen, latest, saved, etag, known }: Index) => {
  writeWhole(
    indexFile,
    JSON.stringify({ chosen, latest, saved, etag, known } satisfies Index),
  );
};

/** Losing this means downloading the same map again, and showing the latest one. */
const readIndex = (): Index => {
  try {
    if (indexFile.exists) return JSON.parse(indexFile.textSync()) as Index;
  } catch (error) {
    console.warn('Could not read which maps are saved', error);
  }

  return { chosen: null, latest: null, saved: [], etag: null, known: null };
};

/** Every map saved was checked before. */
const readPack = (file: File) => JSON.parse(file.textSync()) as MapPack;

/** Where earlier versions of the app kept their only map. */
const onlyFile = new File(directory, 'map-v1.json');
const onlyMeta = new File(directory, 'meta.json');

/** Losing this only means downloading the same map again. */
const readOnlyEtag = () => {
  try {
    return onlyMeta.exists
      ? (JSON.parse(onlyMeta.textSync()) as { etag: string | null }).etag
      : null;
  } catch (error) {
    console.warn('Could not read which map is saved', error);

    return null;
  }
};

/** The map moves first: it can be found again without the index, as on a full disk. */
const adoptOnlyMap = () => {
  try {
    if (!onlyFile.exists) return;
    const revision = mapRevisionOf(readPack(onlyFile));
    const etag = readOnlyEtag();
    onlyFile.moveSync(fileOf(revision.id), { overwrite: true });
    writeIndex({
      chosen: null,
      latest: revision.id,
      saved: [revision],
      etag,
      known: revision.id,
    });
    if (onlyMeta.exists) onlyMeta.delete();
  } catch (error) {
    console.warn('Could not take over the saved map', error);
  }
};

/** The maps that are really here, whatever the index says. */
const findSaved = (indexed: MapRevision[]): MapRevision[] =>
  directory.exists
    ? directory.list().flatMap(({ name }) => {
        const id = Number(/^map-(\d+)\.json$/.exec(name)?.[1]);
        if (!id) return [];
        const known = indexed.find((revision) => revision.id === id);
        if (known) return [known];

        try {
          return [mapRevisionOf(readPack(fileOf(id)))];
        } catch (error) {
          console.warn('Could not read a saved map', error);

          return [];
        }
      })
    : [];

/** With no other map: the only one, if it could not be moved. It is tried again at the next launch. */
const readLastResort = () => {
  try {
    if (onlyFile.exists) return toMapData(readPack(onlyFile), photoBounds);
  } catch (error) {
    console.warn('Could not read the saved map', error);
  }

  return toMapData(null, photoBounds);
};

const load = (): Index & Pick<MapState, 'data'> => {
  adoptOnlyMap();
  const index = readIndex();

  // Passes over one that cannot be read, which can then be downloaded again.
  const open = (saved: MapRevision[]): ReturnType<typeof load> => {
    const next = { ...index, saved };
    const shown = mapToShow(next);
    if (shown === null) return { ...next, data: readLastResort() };

    try {
      return {
        ...next,
        data: toMapData(readPack(fileOf(shown)), photoBounds),
      };
    } catch (error) {
      console.warn('Could not read a saved map', error);

      return open(saved.filter(({ id }) => id !== shown));
    }
  };

  return open(findSaved(index.saved));
};

// Read at once, so that nothing, the background location task included, ever starts without it.
let state: MapState = {
  ...load(),
  offered: [],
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
  status: Partial<Pick<MapState, 'syncing' | 'problem' | 'later' | 'offered'>>,
) => {
  setState(status);
};

/** The map shown, as base64, for the 3D view. Empty without one. */
export const readSavedMap = async () => {
  const shown = mapToShow(state);

  return shown === null ? '' : fileOf(shown).base64();
};

/** The version of the latest map on this device, or null to get it whole. */
export const latestEtag = () =>
  state.saved.some(({ id }) => id === state.latest) ? state.etag : null;

const readShown = (id: number) => {
  try {
    return toMapData(readPack(fileOf(id)), photoBounds);
  } catch (error) {
    console.warn('Could not read a saved map', error);
    // Offered for download again.
    setState({ saved: state.saved.filter((revision) => revision.id !== id) });
    throw new Error(
      'That map cannot be read on this device. Download it again.',
      { cause: error },
    );
  }
};

/** Takes on a change and shows the map that follows from it. */
const settle = (changes: Partial<Index>) => {
  const next = { ...state, ...changes };
  const shown = mapToShow(next);
  const data =
    shown === null || shown === mapToShow(state)
      ? state.data
      : readShown(shown);
  writeIndex(next);
  setState({ ...changes, data });
};

/** Changes which map is shown, from those on this device. */
export const showMap = (chosen: number | null) => {
  settle({ chosen });
};

/** They have been told of this map. Holds until the app closes even if it cannot be written. */
export const setKnownMap = (known: number) => {
  setState({ known });
  writeIndex(state);
};

/** Hears which map is the latest, whether or not it is on this device. */
export const setLatestMap = (latest: number, etag: string | null) => {
  directory.create({ intermediates: true, idempotent: true });
  settle({
    latest,
    etag,
    // Someone who picked it before it was the latest stays with the latest from here on.
    chosen: state.chosen === null ? null : choose(state.chosen, latest),
  });
};

/** Takes a map off this device. If it was the one shown, the latest is shown instead. */
export const removeMap = (id: number) => {
  if (!mayRemove(id, state)) return;
  settle({
    saved: state.saved.filter((revision) => revision.id !== id),
    ...(state.chosen === id ? { chosen: null } : {}),
  });
  fileOf(id).delete();
};

/** Keeps a map beside the others, once all of it is written. Returns its id. */
export const saveMap = (text: string) => {
  const pack = MapPack.safeParse(JSON.parse(text));
  if (!pack.success)
    throw new Error(
      'This version of the app cannot read the new map. Update the app.',
    );
  const revision = mapRevisionOf(pack.data);
  const data = toMapData(pack.data, photoBounds);
  directory.create({ intermediates: true, idempotent: true });
  writeWhole(fileOf(revision.id), text);
  const next = {
    ...state,
    known: knownBefore(state.known, state.saved, revision.id),
    saved: [...state.saved.filter(({ id }) => id !== revision.id), revision],
  };
  writeIndex(next);
  setState({
    saved: next.saved,
    known: next.known,
    ...(mapToShow(next) === revision.id ? { data } : {}),
  });

  return revision.id;
};
