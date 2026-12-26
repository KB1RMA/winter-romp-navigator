import { feelSharingOn } from '@/services/haptics';
import { startSharing as share } from '@/services/location';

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
