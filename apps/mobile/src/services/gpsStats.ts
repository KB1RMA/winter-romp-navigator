import { requireOptionalNativeModule } from 'expo';
import { addFix, addSent, type GpsDetails, type GpsFix } from '@/model/gpsLog';
import { getState } from '@/storage/appState';
import { changeWatching, updateGpsLog } from '@/storage/gpsLogStore';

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
 * Logs a position the app got anyway, while the GPS stats are on. They never ask for one themselves: that would use
 * the battery they are there to measure.
 */
export const noteFix = (fix: GpsFix) => {
  if (!getState().gpsStats) return;
  void readDetails().then((details) => {
    updateGpsLog((log) => addFix(log, fix, details, Date.now()));
  });
};

/** Logs whether a position reached the group. */
export const noteSent = (arrived: boolean) => {
  if (!getState().gpsStats) return;
  updateGpsLog((log) => addSent(log, arrived, Date.now()));
};

export { changeWatching as noteWatching };
