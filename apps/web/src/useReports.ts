import type { ReportFeed } from '@romp/shared';
import { buildObstacles } from '@/model/obstacles';
import { buildPointsOfInterest } from '@/model/pointsOfInterest';
import { noReports } from '@/model/reports';
import { call } from './api';
import { usePlaces } from './places';
import { useResource } from './useResource';

/** Obstacles and what people said about them, refreshed about once a minute, as in the app. */
export const useReports = () => {
  const places = usePlaces();
  const { data, error, reload } = useResource(
    'reports',
    () => call<ReportFeed>('GET', '/reports'),
    60_000,
  );

  const obstacles = data
    ? buildObstacles(places, { ...noReports, feed: data })
    : null;

  return {
    obstacles,
    /** The named places on the map, each with its own reports. */
    points: obstacles ? buildPointsOfInterest(places, obstacles) : null,
    photos: data?.photos ?? false,
    error,
    reload,
  };
};
