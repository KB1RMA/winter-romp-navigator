import { emptyGpsLog, type GpsLog } from '@/model/gpsLog';

/** Kept in memory only: where someone has been is not worth saving for a test tool. */
type GpsLogState = {
  log: GpsLog;
  /** How many open screens follow this device. Counted even while the stats are off. */
  watching: number;
};

let state: GpsLogState = { log: emptyGpsLog, watching: 0 };
const listeners = new Set<() => void>();

const set = (changes: Partial<GpsLogState>) => {
  state = { ...state, ...changes };
  listeners.forEach((listener) => {
    listener();
  });
};

export const getGpsLog = () => state;

export const updateGpsLog = (update: (log: GpsLog) => GpsLog) => {
  set({ log: update(state.log) });
};

export const clearGpsLog = () => {
  set({ log: emptyGpsLog });
};

export const changeWatching = (by: 1 | -1) => {
  set({ watching: state.watching + by });
};

export const subscribeToGpsLog = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};
