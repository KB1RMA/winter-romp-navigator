import {
  isRough,
  isShareable,
  NearbyFix,
  PALETTE,
  type Position,
} from '@romp/shared';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { ApiError, api } from './api';
import { noteFixes, noteSent, noteStopped, noteWatching } from './gpsStats';
import { crumbsFrom, type DrivenFix } from '@/model/driven';
import { distanceMeters, type LngLat } from '@/model/geo';
import type { TrackPoint } from '@/model/gpx';
import { isDue, SHARING_LIMIT_MS } from '@/model/sharing';
import { clock } from '@/model/steadyClock';
import type { Fix } from '@/model/trailMatch';
import { getState, ready, setState } from '@/storage/appState';
import { saveCrumbs } from '@/storage/drivenStore';
import { getMapData } from '@/storage/mapStore';
import { appendPoints, saveTrack } from '@/storage/trackStore';

const TASK = 'romp-location';

const MIN_POINT_SPACING_METERS = 3;
const MAX_POINT_ERROR_METERS = 30;
const MAX_NEARBY_AGE_MS = 60_000;

const orNull = (value: number | null | undefined) =>
  value === null || value === undefined || value < 0 ? null : value;

/** Whether a fix is good enough to keep. An unknown error, which iOS gives as a negative one, is not. */
const isPrecise = ({ coords }: Location.LocationObject) =>
  (orNull(coords.accuracy) ?? Infinity) <= MAX_POINT_ERROR_METERS;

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

const note = (locations: Location.LocationObject[]) => {
  noteFixes(
    locations.map((location) => ({
      ...toPosition(location),
      altitudeAccuracy: orNull(location.coords.altitudeAccuracy),
      simulated: location.mocked ?? false,
    })),
  );
};

/**
 * The position on its way to the group, if any. Only one at a time, so that none can arrive after
 * a newer one, or after a removal.
 */
let sending: Promise<void> | null = null;

/** How many removals are on their way. A position sent meanwhile could be removed with the old one. */
let removals = 0;

/** Saved no more often than this, since fixes come every few seconds. */
const USABLE_FIX_SAVED_MS = 15_000;

/** Remembers that this phone still has a position worth sharing, so that the screen can say when it does not. */
const noteUsableFix = async () => {
  const now = Date.now();
  if (Math.abs(now - (getState().usableFixAt ?? 0)) >= USABLE_FIX_SAVED_MS)
    await setState({ usableFixAt: now }).catch((error: unknown) => {
      // Sharing must not stop because of it.
      console.warn('Could not save when GPS last worked', error);
    });
};

/** When this phone last had a good position, sent or not. */
let goodAt: number | null = null;

const share = async (locations: Location.LocationObject[]) => {
  const { session, sharingUntil } = getState();
  if (!session || !sharingUntil) return;
  if (Date.now() > sharingUntil) return endSharing();
  const positions = locations.map(toPosition);
  goodAt = positions.findLast((fix) => !isRough(fix))?.at ?? goodAt;
  const position = positions.findLast(isShareable);
  // The group keeps the last one, which shows its age.
  if (!position) return;
  await noteUsableFix();
  const { lastSent } = getState();
  // They may have stopped, or changed groups, while that was saved.
  if (getState().session?.token !== session.token || !getState().sharingUntil)
    return;
  if (sending || removals > 0 || !isDue(position, lastSent, goodAt)) return;
  // They may stop, or change groups, while this is on its way.
  const stillIn = () => getState().session?.token === session.token;

  const sent = api.sendPosition(session, position);
  sending = sent.catch(() => undefined);
  // On its own, so that it counts the request alone and can never get in the way of sharing.
  void sent.then(
    () => {
      noteSent(true);
    },
    () => {
      noteSent(false);
    },
  );

  try {
    await sent;
    if (stillIn() && getState().sharingUntil)
      await setState({ lastSent: position });
  } catch (error) {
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

const onTheGrounds = ({ lat, lon }: { lat: number; lon: number }) => {
  const [west, south, east, north] = getMapData().trailBounds;

  return (
    lat >= south - MARGIN_DEGREES &&
    lat <= north + MARGIN_DEGREES &&
    lon >= west - MARGIN_DEGREES &&
    lon <= east + MARGIN_DEGREES
  );
};

/** Remembers, on this phone only, the ground driven at the event. */
const remember = async (locations: Location.LocationObject[]) => {
  const fixes = locations
    .filter(isPrecise)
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
    .filter(isPrecise)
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
    note(data.locations);
    await Promise.all([
      record(data.locations),
      remember(data.locations),
      share(data.locations),
    ]);
  },
);

/** Starts, retunes or stops location updates to match what is switched on. */
const syncUpdates = async () => {
  const { sharingUntil, recordingId } = getState();

  if (!sharingUntil && !recordingId) {
    if (await Location.hasStartedLocationUpdatesAsync(TASK))
      await Location.stopLocationUpdatesAsync(TASK);
    noteStopped();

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
        : 'Sharing with your group. Open the app to stop.',
      notificationColor: PALETTE.forest.light,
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
 * Nothing is sent. Ground driven at the event is remembered on this phone. Positions are dated by `clock`, so compare
 * them with `clock.now()`, and do not save or send them.
 */
export const watchPosition = (
  onPosition: (fix: Fix) => void,
  onProblem: (error: Error) => void,
) => {
  let stopped = false;
  const stopCounting = noteWatching();

  const onLocation = (location: Location.LocationObject) => {
    if (stopped) return;
    note([location]);
    onPosition({
      ...toPosition(location),
      at: clock.dated(location.timestamp),
    });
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
    stopCounting();
    if (!stopped)
      onProblem(error instanceof Error ? error : new Error('No location'));
  });

  return () => {
    stopped = true;
    stopCounting();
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
  if (
    !fix.success ||
    fix.data.accuracy === null ||
    Date.now() - location.timestamp > MAX_NEARBY_AGE_MS
  )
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
    // Counts the wait from now.
    usableFixAt: Date.now(),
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
