import { deleteSharedGpsLog } from '@/services/shareGpsLog';
import { setState } from '@/storage/appState';
import { deleteGpsLog } from '@/storage/gpsLog';

export { shareGpsLog } from '@/services/shareGpsLog';

/** Each time starts with an empty log, and switching off leaves none behind. */
export const changeGpsStats = async (gpsStats: boolean) => {
  await setState({ gpsStats });
  await deleteGpsLog();
  deleteSharedGpsLog();
};
