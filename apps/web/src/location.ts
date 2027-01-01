import { clock } from '../../mobile/src/model/steadyClock.ts';
import type { Fix } from '@/model/trailMatch';

/** A browser may stay quiet while nothing moves. Past this, ask it again, so a parked truck never looks lost. */
const QUIET_MS = 4_000;
const OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  // Never one from before: the age on screen has to be true.
  maximumAge: 0,
  timeout: 15_000,
};
const DENIED = 1;

/** Some browsers say NaN, not null, for what they do not know. */
const known = (value: number | null) =>
  value !== null && Number.isFinite(value) ? value : null;

export const toFix = (
  coords: Omit<GeolocationCoordinates, 'toJSON'>,
  at: number,
): Fix => ({
  lon: coords.longitude,
  lat: coords.latitude,
  accuracy: known(coords.accuracy),
  heading: known(coords.heading),
  speed: known(coords.speed),
  at,
});

export const describeProblem = ({
  code,
}: Pick<GeolocationPositionError, 'code'>) =>
  code === DENIED
    ? 'Allow location for this site in your browser and device settings, then reload the page.'
    : 'This device cannot find its position. Check that location is on.';

/**
 * Reports this device's position for as long as the page is open. Returns a function that stops it.
 * The positions stay in this browser: nothing is sent.
 */
export const watchPosition = (
  onPosition: (fix: Fix) => void,
  onProblem: (message: string) => void,
) => {
  const { geolocation } = navigator;
  const state = { heardAt: 0, asking: false, over: false };

  const hear = ({ coords, timestamp }: GeolocationPosition) => {
    if (state.over) return;
    state.heardAt = clock.now();
    onPosition(toFix(coords, clock.dated(timestamp)));
  };

  const watch = geolocation.watchPosition(
    hear,
    (error) => {
      if (!state.over) onProblem(describeProblem(error));
    },
    OPTIONS,
  );
  const timer = setInterval(() => {
    // Not before the first one, while the browser may still be asking for permission.
    if (!state.heardAt || state.asking) return;
    if (clock.now() - state.heardAt < QUIET_MS) return;
    state.asking = true;
    geolocation.getCurrentPosition(
      (position) => {
        state.asking = false;
        hear(position);
      },
      // The view already says how old the last one is.
      () => {
        state.asking = false;
      },
      OPTIONS,
    );
  }, 1_000);

  return () => {
    state.over = true;
    geolocation.clearWatch(watch);
    clearInterval(timer);
  };
};
