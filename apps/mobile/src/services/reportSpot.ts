import * as Location from 'expo-location';
import type { LngLat } from '@/model/geo';
import { requestLocation, withGpsFallback } from './location';

/** Beyond this, a report could end up at the wrong obstacle. */
const MAX_ERROR_M = 50;

/** Where this device is, if that is known well enough to report something there. */
export const findSpot = async (): Promise<LngLat> => {
  await requestLocation();
  const { coords } = await withGpsFallback((extra) =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      ...extra,
    }),
  );
  if ((coords.accuracy ?? Infinity) > MAX_ERROR_M)
    throw new Error(
      "Your device isn't sure where it is yet. Wait a moment under open sky, then try again.",
    );

  return [coords.longitude, coords.latitude];
};
