export type LngLat = [lon: number, lat: number];

const EARTH_RADIUS_M = 6_371_000;
const METERS_PER_MILE = 1609.344;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const distanceMeters = ([lon1, lat1]: LngLat, [lon2, lat2]: LngLat) => {
  const a =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(radians(lon2 - lon1) / 2) ** 2;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
};

export const lengthMiles = (line: LngLat[]) =>
  line.reduce((sum, point, index) => {
    const previous = line[index - 1];

    return previous ? sum + distanceMeters(previous, point) : sum;
  }, 0) / METERS_PER_MILE;

export const formatMiles = (miles: number) =>
  miles < 0.1 ? `${Math.round(miles * 5280)} ft` : `${miles.toFixed(1)} mi`;

export const formatTime = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const formatAge = (at: number, now: number) => {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;

  return `${Math.floor(minutes / 60)} hr ago`;
};
