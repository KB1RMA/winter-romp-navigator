import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TrackPoint } from '@/model/gpx';
import type { SavedTrack, ScoutTrack } from '@/model/scoutTrack';

const infoKey = (id: string) => `track:${id}`;
const chunkPrefix = (id: string) => `points:${id}:`;

const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

export const subscribeToTracks = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const saveTrack = async ({
  id,
  name,
  oneWay,
  difficulty,
  notes,
  startedAt,
}: ScoutTrack) => {
  await AsyncStorage.setItem(
    infoKey(id),
    JSON.stringify({ id, name, oneWay, difficulty, notes, startedAt }),
  );
  notify();
};

/** Each batch is its own entry, so a crash mid-recording loses nothing already written. */
export const appendPoints = async (id: string, points: TrackPoint[]) => {
  if (points.length === 0) return;
  const first = String(points[0]?.at ?? Date.now()).padStart(15, '0');
  await AsyncStorage.setItem(chunkPrefix(id) + first, JSON.stringify(points));
  notify();
};

export const deleteTrack = async (id: string) => {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(
    keys.filter(
      (key) => key === infoKey(id) || key.startsWith(chunkPrefix(id)),
    ),
  );
  notify();
};

export const loadTracks = async (): Promise<SavedTrack[]> => {
  const keys = await AsyncStorage.getAllKeys();
  const entries = await AsyncStorage.multiGet(
    keys
      .filter((key) => key.startsWith('track:') || key.startsWith('points:'))
      .sort(),
  );
  const parsed = entries.flatMap(([key, value]) =>
    value ? [{ key, value: JSON.parse(value) as unknown }] : [],
  );

  return parsed
    .filter(({ key }) => key.startsWith('track:'))
    .map(({ value }) => value as ScoutTrack)
    .map((track) => ({
      ...track,
      points: parsed
        .filter(({ key }) => key.startsWith(chunkPrefix(track.id)))
        .flatMap(({ value }) => value as TrackPoint[]),
    }))
    .sort((a, b) => b.startedAt - a.startedAt);
};
