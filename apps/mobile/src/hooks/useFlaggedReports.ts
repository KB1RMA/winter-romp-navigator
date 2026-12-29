import type { FlaggedReport } from '@romp/shared';
import { useCallback, useEffect, useState } from 'react';
import { reportApi } from '@/services/reportApi';
import { flaggedPhotoFile } from '@/services/reportPhotos';

export type FlaggedWithPhoto = FlaggedReport & { photoUri: string | null };

const load = (token: string): Promise<FlaggedWithPhoto[]> =>
  reportApi.flagged(token).then((reports) =>
    Promise.all(
      reports.map(async (report) => {
        if (!report.photo) return { ...report, photoUri: null };
        const file = flaggedPhotoFile(report.id);
        // The words can be judged without it.
        const photoUri = await reportApi
          .fetchFlaggedPhoto(token, report.id, file)
          .then(({ uri }) => uri)
          .catch(() => null);

        return { ...report, photoUri };
      }),
    ),
  );

/** Reports that people flagged, with what others can no longer see. */
export const useFlaggedReports = (token: string) => {
  // Null until loaded, or if that failed.
  const [reports, setReports] = useState<FlaggedWithPhoto[] | null>(null);
  useEffect(() => {
    load(token).then(setReports).catch(console.warn);
  }, [token]);

  const refresh = useCallback(async () => {
    setReports(await load(token));
  }, [token]);

  return { reports, refresh };
};
