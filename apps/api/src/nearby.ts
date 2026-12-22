import type { NearbyFix } from '@romp/shared';

/** How long people nearby can ask to join before the group closes itself to them again. */
export const WINDOW_MS = 10 * 60_000;
export const REQUEST_MS = 5 * 60_000;
export const MAX_PENDING = 10;

const NEARBY_METERS = 150;
const MAX_ACCURACY_ALLOWANCE = 50;
const METERS_PER_DEGREE = 111_195;

type Place = { lat: number; lon: number };
export type NearbyWindow = Place & { closesAt: number };

const round = (degrees: number) => Math.round(degrees * 1000) / 1000;

/**
 * Rounds to about 100 m. Positions can be faked, so without this, asking from many
 * places would reveal exactly where the member who opened the window is.
 */
export const roughly = ({ lat, lon }: Place): Place => ({
  lat: round(lat),
  lon: round(lon),
});

const metersBetween = (a: Place, b: Place) =>
  METERS_PER_DEGREE *
  Math.hypot(
    a.lat - b.lat,
    (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180),
  );

export const isOpenTo = (window: NearbyWindow, fix: NearbyFix) =>
  window.closesAt > Date.now() &&
  metersBetween(window, fix) <=
    NEARBY_METERS + Math.min(fix.accuracy ?? 0, MAX_ACCURACY_ALLOWANCE);
