import type { ReportFeed } from '@romp/shared';
import { buildObstacles } from '@/model/obstacles';
import { noReports } from '@/model/reports';
import { call } from './api';
import { PLACES } from './places';
import { useResource } from './useResource';

/** Obstacles and what people said about them, refreshed about once a minute, as in the app. */
export const useReports = () => {
  const { data, error, reload } = useResource(
    'reports',
    () => call<ReportFeed>('GET', '/reports'),
    60_000,
  );

  return {
    obstacles: data
      ? buildObstacles(PLACES, { ...noReports, feed: data })
      : null,
    photos: data?.photos ?? false,
    error,
    reload,
  };
};
