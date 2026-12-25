import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { toGpsCsv } from '@/model/gpsStats';
import { loadGpsLog } from '@/storage/gpsLog';

const logFile = () => new File(Paths.cache, 'romp-gps-log.csv');

export const shareGpsLog = async () => {
  const entries = await loadGpsLog();
  if (entries.length === 0)
    throw new Error(
      'Nothing is logged yet. Open the map with location on, then try again.',
    );
  const file = logFile();
  file.create({ overwrite: true });
  await file.write(toGpsCsv(entries));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });
};

/** The copy made for sharing says where someone has been, so it goes with the log. */
export const deleteSharedGpsLog = () => {
  const file = logFile();
  if (file.exists) file.delete();
};
