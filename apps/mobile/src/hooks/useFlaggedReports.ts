import type { FlaggedReport } from '@romp/shared';
import { useCallback, useEffect, useState } from 'react';
import { reportApi } from '@/services/reportApi';
import { flaggedPhotoFile } from '@/services/reportPhotos';

export type FlaggedWithPhoto = FlaggedReport & { photoUri: string | null };

const load = (key: string): Promise<FlaggedWithPhoto[]> =>
  reportApi.flagged(key).then((reports) =>
    Promise.all(
      reports.map(async (report) => {
        if (!report.photo) return { ...report, photoUri: null };
        const file = flaggedPhotoFile(report.id);
        // The words can be judged without it.
        const photoUri = await reportApi
          .fetchFlaggedPhoto(key, report.id, file)
          .then(({ uri }) => uri)
          .catch(() => null);

        return { ...report, photoUri };
      }),
    ),
  );

/** Reports that people flagged, with what others can no longer see. */
export const useFlaggedReports = (key: string) => {
  // Null until loaded, or if that failed.
  const [reports, setReports] = useState<FlaggedWithPhoto[] | null>(null);
  useEffect(() => {
    load(key).then(setReports).catch(console.warn);
  }, [key]);

  const refresh = useCallback(async () => {
    setReports(await load(key));
  }, [key]);

  return { reports, refresh };
};
