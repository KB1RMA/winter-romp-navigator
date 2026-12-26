import { useEffect, useSyncExternalStore } from 'react';
import { reportActions } from '@/actions/reportActions';
import { buildObstacles, findObstacle } from '@/model/obstacles';
import { buildPointsOfInterest } from '@/model/pointsOfInterest';
import { unfinishedReport } from '@/model/reports';
import { photoFile } from '@/services/reportPhotos';
import { getReportState, subscribeToReports } from '@/storage/reportStore';
import { useAccount } from './useAccount';
import { useAppState } from './useAppState';
import { useMapData } from './useMapData';
import { useForeground } from './useForeground';

/** Slower than groups: conditions change by the hour, not by the second. */
const POLL_MS = 60_000;

/** Every obstacle this device knows, with what people said about it. Works with no signal. */
export const useReports = () => {
  const state = useSyncExternalStore(subscribeToReports, getReportState);
  const { eventCode } = useAppState();
  const { signedIn } = useAccount();
  const { places } = useMapData();
  const onMap = places.features.map(({ properties, geometry }) => ({
    id: properties.id,
    name: properties.name,
    notes: properties.notes,
    unconfirmed: properties.unconfirmed,
    point: geometry.coordinates,
  }));
  const obstacles = buildObstacles(onMap, state);
  const points = buildPointsOfInterest(onMap, obstacles);

  return {
    obstacles,
    /** The named places on the map, each with its own reports. */
    points,
    find: (id: string) =>
      findObstacle(obstacles, state, id) ??
      // One left off the obstacles, such as a parking area, can still be reported on.
      points.find((point) => point.id === id) ??
      null,
    /** A report made on this device, which may be added to. */
    own: (id: string) => state.own.find((report) => report.id === id) ?? null,
    /** The latest one made here that could still use a photo or note. */
    unfinished: (now: number) => unfinishedReport(state, now),
    /** Where a report's photo is stored, or null until it is on this device. */
    photoUri: (id: string) =>
      state.photos.includes(id) ? photoFile(id).uri : null,
    /** False once the server has said it cannot store them. */
    photosWork: state.feed?.photos !== false,
    noticeSeen: state.noticeSeen,
    /** Reports go out only with the event code and a sign-in. */
    canSend: eventCode !== '' && signedIn,
  };
};

/** Sends what is waiting and gets the latest, for as long as the app is open. */
export const useReportSync = () => {
  const { eventCode } = useAppState();
  const { signedIn } = useAccount();
  const foreground = useForeground();
  useEffect(() => {
    reportActions.recoverPhoto().catch(console.warn);
  }, []);

  useEffect(() => {
    if (!eventCode || !signedIn || !foreground) return undefined;

    const sync = () => {
      reportActions.sync().catch(() => {
        // Likely no signal. Whatever is saved here still shows, with its age.
      });
    };

    sync();
    const timer = setInterval(sync, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [eventCode, signedIn, foreground]);
};
