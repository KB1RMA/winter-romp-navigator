import { NearbyFix, type Position } from '@romp/shared';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { ApiError, api } from './api';
import { crumbsFrom, type DrivenFix } from '@/model/driven';
import { distanceMeters, type LngLat } from '@/model/geo';
import type { TrackPoint } from '@/model/gpx';
import type { Precision, ShareResult } from '@/model/gpsStats';
import { trailBounds } from '@/model/trailMap';
import { getState, ready, setState } from '@/storage/appState';
import { saveCrumbs } from '@/storage/drivenStore';
import { logGps } from '@/storage/gpsLog';
import { appendPoints, saveTrack } from '@/storage/trackStore';

const TASK = 'romp-location';
const SHARING_LIMIT_MS = 10 * 3_600_000;

// Moving trucks report often. Parked ones check in once a minute so they still count as present.
const MOVING_INTERVAL_MS = 8_000;
const PARKED_INTERVAL_MS = 60_000;
const MOVED_METERS = 10;

const MIN_POINT_SPACING_METERS = 3;
const MAX_POINT_ERROR_METERS = 30;
const MAX_NEARBY_AGE_MS = 60_000;

const orNull = (value: number | null | undefined) =>
  value === null || value === undefined || value < 0 ? null : value;

const toPosition = ({
  coords,
  timestamp,
}: Location.LocationObject): Position => ({
  lat: coords.latitude,
  lon: coords.longitude,
  accuracy: orNull(coords.accuracy),
  heading: orNull(coords.heading),
  speed: orNull(coords.speed),
  at: Math.round(timestamp),
  source: 'app',
});

const logFix = ({ coords, timestamp, mocked }: Location.LocationObject) => {
  logGps({
    kind: 'fix',
    at: Math.round(timestamp),
    seenAt: Date.now(),
    lat: coords.latitude,
    lon: coords.longitude,
    accuracy: coords.accuracy,
    speed: coords.speed,
    heading: coords.heading,
    altitude: coords.altitude,
    altitudeAccuracy: coords.altitudeAccuracy,
    simulated: mocked ?? false,
  });
};

const isDue = (position: Position, last: Position | null) => {
  if (!last) return true;
  const elapsed = position.at - last.at;
  const moved =
    distanceMeters([last.lon, last.lat], [position.lon, position.lat]) >
    MOVED_METERS;

  return (
    elapsed >= PARKED_INTERVAL_MS || (moved && elapsed >= MOVING_INTERVAL_MS)
  );
};

/**
 * The position on its way to the group, if any. Only one at a time, so that none can arrive after
 * a newer one, or after a removal.
 */
let sending: Promise<void> | null = null;

/** How many removals are on their way. A position sent meanwhile could be removed with the old one. */
let removals = 0;

/** Anything vaguer, as with precise location switched off, would show the truck in the wrong place. */
const MAX_SHARED_ERROR_METERS = 1_000;

const share = async (location: Location.LocationObject) => {
  const { session, sharingUntil, lastSent } = getState();
  if (!session || !sharingUntil) return;
  if (Date.now() > sharingUntil) return endSharing();
  const position = toPosition(location);

  const log = (outcome: ShareResult['outcome']) => {
    const { accuracy } = location.coords;
    logGps({ kind: 'share', seenAt: Date.now(), accuracy, outcome });
  };

  if ((position.accuracy ?? 0) > MAX_SHARED_ERROR_METERS) {
    log('held back');

    return;
  }

  if (sending || removals > 0 || !isDue(position, lastSent)) return;
  // They may stop, or change groups, while this is on its way.
  const stillIn = () => getState().session?.token === session.token;

  const sent = api.sendPosition(session, position);
  sending = sent.catch(() => undefined);

  try {
    await sent;
    log('sent');
    if (stillIn() && getState().sharingUntil)
      await setState({ lastSent: position });
  } catch (error) {
    log('failed');
    // Lost signal: the next fix tries again. A 401 means the group has ended.
    if (error instanceof ApiError && error.status === 401 && stillIn())
      await forgetGroup({ removed: true });
  } finally {
    sending = null;
  }
};

let anchor: DrivenFix | null = null;

/** About 200 m around the trails. */
const MARGIN_DEGREES = 0.002;
const [west, south, east, north] = trailBounds;

const onTheGrounds = ({ lat, lon }: { lat: number; lon: number }) =>
  lat >= south - MARGIN_DEGREES &&
  lat <= north + MARGIN_DEGREES &&
  lon >= west - MARGIN_DEGREES &&
  lon <= east + MARGIN_DEGREES;

/** Remembers, on this phone only, the ground driven at the event. */
const remember = async (locations: Location.LocationObject[]) => {
  const fixes = locations
    .filter(({ coords }) => (coords.accuracy ?? 0) <= MAX_POINT_ERROR_METERS)
    .map(({ coords, timestamp }) => ({
      lon: coords.longitude,
      lat: coords.latitude,
      at: Math.round(timestamp),
    }))
    .filter(onTheGrounds);
  const last = fixes.at(-1);
  if (!last) return;
  const walked = crumbsFrom(anchor, fixes);
  anchor = walked.anchor;
  await saveCrumbs(new Date(last.at).getFullYear(), walked.crumbs);
};

let lastPoint: TrackPoint | null = null;

const record = async (locations: Location.LocationObject[]) => {
  const { recordingId } = getState();
  if (!recordingId) return;
  const points = locations
    .filter(({ coords }) => (coords.accuracy ?? 0) <= MAX_POINT_ERROR_METERS)
    .map(({ coords, timestamp }) => ({
      lon: coords.longitude,
      lat: coords.latitude,
      ele: coords.altitude,
      at: Math.round(timestamp),
    }))
    .reduce<TrackPoint[]>((kept, point) => {
      const previous = kept.at(-1) ?? lastPoint;
      const isNew =
        !previous ||
        distanceMeters([previous.lon, previous.lat], [point.lon, point.lat]) >=
          MIN_POINT_SPACING_METERS;

      return isNew ? [...kept, point] : kept;
    }, []);
  lastPoint = points.at(-1) ?? lastPoint;
  await appendPoints(recordingId, points);
};

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  TASK,
  async ({ data, error }) => {
    if (error) {
      console.warn('Location update failed', error.message);

      return;
    }

    await ready;
    data.locations.forEach(logFix);
    const latest = data.locations.at(-1);
    await Promise.all([
      record(data.locations),
      remember(data.locations),
      latest && share(latest),
    ]);
  },
);

/** Starts, retunes or stops location updates to match what is switched on. */
const syncUpdates = async () => {
  const { sharingUntil, recordingId } = getState();

  if (!sharingUntil && !recordingId) {
    if (await Location.hasStartedLocationUpdatesAsync(TASK))
      await Location.stopLocationUpdatesAsync(TASK);

    return;
  }

  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: recordingId
      ? Location.Accuracy.BestForNavigation
      : Location.Accuracy.High,
    timeInterval: recordingId ? 1_000 : 5_000,
    distanceInterval: 0,
    activityType: Location.ActivityType.OtherNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: recordingId
        ? 'Recording your track'
        : 'Sharing your location',
      notificationBody: recordingId
        ? 'Open the app to stop recording.'
        : 'Your group can see your truck. Open the app to stop.',
      notificationColor: '#1F3D2B',
    },
  });
};

/**
 * Retunes after something is switched off. Android refuses to restart the foreground service from
 * the background, so a failure here must not stop the rest. Opening the app tries again.
 */
const retuneUpdates = () =>
  syncUpdates().catch((error: unknown) => {
    console.warn('Could not retune location updates', error);
  });

/** "While using" is enough: updates continue in the background because the driver started them. */
export const requestLocation = async () => {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted)
    throw new Error(
      "Allow location access for No Whining in your phone's settings.",
    );

  return permission;
};

/** What this phone lets the app know. Never asks. */
export const readPrecision = async (): Promise<Precision> => {
  const { granted, ios, android } =
    await Location.getForegroundPermissionsAsync();
  if (!granted) return 'not allowed';

  return ios?.accuracy === 'reduced' || android?.accuracy === 'coarse'
    ? 'approximate'
    : 'precise';
};

/** An approximate position can be kilometers off, but looks like any other on the map. */
export const requestPreciseLocation = async () => {
  const { ios, android } = await requestLocation();
  if (ios?.accuracy === 'reduced' || android?.accuracy === 'coarse')
    throw new Error(
      "Turn on precise location for No Whining in your phone's settings. An approximate one would show your truck in the wrong place.",
    );
};

/** What expo-location calls a request that failed because someone said no to Android's prompt. */
const DECLINED = 'ERR_LOCATION_SETTINGS_UNSATISFIED';

/** Set once someone says no, so they are not asked again at every request. */
let gpsOnly = false;

/**
 * Android asks to turn on Google's Location Accuracy, and fails the request for someone
 * who says no, although GPS works without it. Then ask again, without the question.
 */
export const withGpsFallback = async <T>(
  request: (extra: Location.LocationOptions) => Promise<T>,
) => {
  const quiet = { mayShowUserSettingsDialog: false };
  // With location switched off altogether there is nothing to fall back on, so Android
  // may ask to switch it on.
  if (gpsOnly && (await Location.hasServicesEnabledAsync()))
    return request(quiet);

  try {
    return await request({});
  } catch (error) {
    const declined =
      error instanceof Error && 'code' in error && error.code === DECLINED;
    if (!declined || !(await Location.hasServicesEnabledAsync())) throw error;
    gpsOnly = true;

    return request(quiet);
  }
};

/** Where this phone is right now, as [longitude, latitude]. */
export const findMe = async (): Promise<LngLat> => {
  await requestLocation();
  const { coords } = await withGpsFallback((extra) =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      ...extra,
    }),
  );

  return [coords.longitude, coords.latitude];
};

/**
 * Reports this device's position about once a second while the app is open. Returns a function that stops it.
 *
 * Nothing is sent. Ground driven at the event is remembered on this phone.
 */
export const watchPosition = (
  onPosition: (position: Position) => void,
  onProblem: (error: Error) => void,
) => {
  let stopped = false;

  const onLocation = (location: Location.LocationObject) => {
    if (stopped) return;
    logFix(location);
    onPosition(toPosition(location));
    remember([location]).catch((error: unknown) => {
      console.warn('Could not save the drive history', error);
    });
  };

  const watching = requestLocation().then(() =>
    withGpsFallback((extra) =>
      Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1_000,
          distanceInterval: 0,
          ...extra,
        },
        onLocation,
      ),
    ),
  );
  watching.catch((error: unknown) => {
    if (!stopped)
      onProblem(error instanceof Error ? error : new Error('No location'));
  });

  return () => {
    stopped = true;
    // A failure to start was already reported.
    void watching.then(
      (subscription) => {
        subscription.remove();
      },
      () => undefined,
    );
  };
};

/** A fresh fix, good enough to tell who is standing close by. */
export const findNearbyFix = async (): Promise<NearbyFix> => {
  const { ios, android } = await requestLocation();
  if (ios?.accuracy === 'reduced' || android?.accuracy === 'coarse')
    throw new Error(
      "Turn on precise location for No Whining in your phone's settings. An approximate one can't tell who is nearby.",
    );
  const location = await withGpsFallback((extra) =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      ...extra,
    }),
  );
  const fix = NearbyFix.safeParse(toPosition(location));
  if (!fix.success || Date.now() - location.timestamp > MAX_NEARBY_AGE_MS)
    throw new Error(
      "Your phone isn't sure where it is yet. Wait a moment under open sky, then try again.",
    );

  return fix.data;
};

/** What to save when sharing stops, whatever the reason. */
const sharingOff = () => {
  const { session, positionToClear } = getState();

  return {
    sharingUntil: null,
    lastSent: null,
    // A copy, so that a removal under way can tell this one apart from its own.
    positionToClear: session ? { ...session } : positionToClear,
  };
};

export const startSharing = async () => {
  await requestPreciseLocation();
  await setState({
    sharingUntil: Date.now() + SHARING_LIMIT_MS,
    lastSent: null,
  });

  try {
    await syncUpdates();
  } catch (error) {
    // Updates may have been running for a recording, and sent one already.
    await setState(sharingOff());
    throw error;
  }
};

/**
 * Takes this device's last position off the group's map, if that is still to be done. Fails
 * without a signal, and can be tried again.
 */
export const clearOldPosition = async () => {
  // One already on its way could arrive after this and put the truck back.
  await sending;
  const { positionToClear, session, sharingUntil } = getState();
  if (!positionToClear) return;
  // They share with that group again, so a new position takes the old one's place.
  if (sharingUntil && session?.token === positionToClear.token) return;

  removals += 1;

  try {
    await api.clearPosition(positionToClear);
  } catch (error) {
    // The group has ended or they have left it, and the position went with that.
    if (!(error instanceof ApiError && [401, 404].includes(error.status)))
      throw error;
  } finally {
    removals -= 1;
  }

  // Sharing may have started and stopped again meanwhile, which needs a turn of its own.
  if (getState().positionToClear === positionToClear)
    await setState({ positionToClear: null });
};

/** Stops on the phone first, so a lost connection can never keep sharing switched on. */
export const stopSharing = async () => {
  await setState(sharingOff());
  await retuneUpdates();
  await clearOldPosition().catch((error: unknown) => {
    // They turned it on again meanwhile.
    if (getState().sharingUntil) return;
    throw new Error(
      'Sharing is off, but your group may still see your last position. It is removed once this app is open and has a signal.',
      { cause: error },
    );
  });
};

/**
 * Sharing has run out, maybe with the screen off. The phone may put the app to sleep as soon as
 * location updates stop, so the position is removed first.
 */
const endSharing = async () => {
  await setState(sharingOff());
  await clearOldPosition().catch((error: unknown) => {
    console.warn('Could not remove the last position yet', error);
  });
  await retuneUpdates();
};

/** `removed` means the server no longer has this member, nor their position. */
export const forgetGroup = async ({ removed = false } = {}) => {
  const { session, sharingUntil, positionToClear } = getState();
  // One left to remove from another group still has to be.
  const elsewhere =
    positionToClear?.token === session?.token ? null : positionToClear;
  const unremoved = sharingUntil ? session : positionToClear;
  await setState({
    session: null,
    sharingUntil: null,
    lastSent: null,
    positionToClear: removed ? elsewhere : unremoved,
  });
  await retuneUpdates();
};

export const startRecording = async () => {
  await requestLocation();
  const id = Crypto.randomUUID();
  const startedAt = Date.now();
  lastPoint = null;
  await saveTrack({
    id,
    name: `Track ${new Date(startedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`,
    oneWay: false,
    difficulty: null,
    notes: '',
    startedAt,
  });
  await setState({ recordingId: id });

  try {
    await syncUpdates();
  } catch (error) {
    await setState({ recordingId: null });
    throw error;
  }
};

export const stopRecording = async () => {
  await setState({ recordingId: null });
  await syncUpdates();
};

/** After a restart or a return to the app, matches updates to what is switched on. */
export const resumeLocation = async () => {
  await ready;
  const { sharingUntil } = getState();
  if (sharingUntil && Date.now() > sharingUntil) await endSharing();
  else await syncUpdates();
};
