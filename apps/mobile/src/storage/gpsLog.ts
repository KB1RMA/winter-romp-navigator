import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addGpsEntry,
  emptyGpsStats,
  type GpsEntry,
  type GpsStats,
} from '@/model/gpsStats';
import { getState } from './appState';

const PREFIX = 'gps-log:';
/** Enough for a long trail, and small enough to keep and send. */
const KEEP_MS = 2 * 3_600_000;
const SAVE_EVERY_MS = 30_000;

const keyFor = (at: number) => PREFIX + String(at).padStart(15, '0');

let stats = emptyGpsStats;
let unsaved: GpsEntry[] = [];
/** One change at a time, so that nothing is written after the log is deleted. */
let writing: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

export const subscribeToGpsStats = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const getGpsStats = (): GpsStats => stats;

const next = (change: () => Promise<void>) => {
  const done = writing.then(change);
  writing = done.catch(() => undefined);

  return done;
};

const logKeys = async () =>
  (await AsyncStorage.getAllKeys())
    .filter((key) => key.startsWith(PREFIX))
    .sort();

const save = () => {
  const [first] = unsaved;
  if (!first) return writing;
  const entries = JSON.stringify(unsaved);
  unsaved = [];

  return next(async () => {
    await AsyncStorage.setItem(keyFor(first.seenAt), entries);
    const oldest = keyFor(Date.now() - KEEP_MS);
    await AsyncStorage.multiRemove(
      (await logKeys()).filter((key) => key < oldest),
    );
  });
};

/** Does nothing unless GPS stats are on. */
export const logGps = (entry: GpsEntry) => {
  if (!getState().gpsStats) return;
  const updated = addGpsEntry(stats, entry);
  if (updated === stats) return;
  stats = updated;
  unsaved = [...unsaved, entry];
  notify();

  if (entry.seenAt - (unsaved[0]?.seenAt ?? 0) >= SAVE_EVERY_MS)
    save().catch((error: unknown) => {
      console.warn('Could not save the GPS log', error);
    });
};

/** About the last 2 hours, oldest first. */
export const loadGpsLog = async (): Promise<GpsEntry[]> => {
  await save();
  const saved = await AsyncStorage.multiGet(await logKeys());

  return saved.flatMap(([, value]) =>
    value ? (JSON.parse(value) as GpsEntry[]) : [],
  );
};

export const deleteGpsLog = () => {
  stats = emptyGpsStats;
  unsaved = [];
  notify();

  return next(async () => {
    await AsyncStorage.multiRemove(await logKeys());
  });
};
