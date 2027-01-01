import { requireOptionalNativeModule } from 'expo';
import { addFix, addSent, type GpsDetails, type GpsFix } from '@/model/gpsLog';
import { getState } from '@/storage/appState';
import {
  changeWatching,
  endGpsRun,
  getGpsLog,
  updateGpsLog,
} from '@/storage/gpsLogStore';

// Missing on Android, and in a build from before it was added.
const device = requireOptionalNativeModule<{
  readGps?: () => Promise<GpsDetails>;
}>('DeviceLoad');

const readDetails = async () => {
  try {
    return (await device?.readGps?.()) ?? null;
  } catch (error) {
    console.warn('No GPS details', error);

    return null;
  }
};

/**
 * Logs positions the app got anyway, oldest first, while the GPS stats are on. They never ask for one themselves: that
 * would use the battery they are there to measure.
 */
export const noteFixes = (fixes: GpsFix[]) => {
  if (!getState().gpsStats) return;
  const { run } = getGpsLog();
  void readDetails().then((details) => {
    // Switched off, or started over, meanwhile.
    if (getGpsLog().run !== run) return;
    const now = Date.now();
    updateGpsLog((log) =>
      fixes.reduce((before, fix) => addFix(before, fix, details, now), log),
    );
  });
};

/** Logs whether a position reached the group. */
export const noteSent = (arrived: boolean) => {
  if (!getState().gpsStats) return;
  updateGpsLog((log) => addSent(log, arrived, Date.now()));
};

/** Call when something stops asking for positions. */
export const noteStopped = () => {
  const { sharingUntil, recordingId } = getState();
  if (getGpsLog().watching === 0 && !sharingUntil && !recordingId) endGpsRun();
};

/** Counts an open screen that asks for positions. Returns a function that stops counting it, however often it is called. */
export const noteWatching = () => {
  let counted = true;
  changeWatching(1);

  return () => {
    if (!counted) return;
    counted = false;
    changeWatching(-1);
    noteStopped();
  };
};
