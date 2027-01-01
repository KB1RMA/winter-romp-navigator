import { feelSharingOn } from '@/services/haptics';
import { startSharing as share } from '@/services/location';
import { setState } from '@/storage/appState';
import { clearGpsLog } from '@/storage/gpsLogStore';

export {
  clearOldPosition,
  findMe,
  requestLocation,
  requestPreciseLocation,
  startRecording,
  stopRecording,
  stopSharing,
} from '@/services/location';

export const startSharing = async () => {
  await share();
  feelSharingOn();
};

/** Measuring starts over each time it is switched on. */
export const changeGpsStats = (gpsStats: boolean) => {
  clearGpsLog();

  return setState({ gpsStats });
};
