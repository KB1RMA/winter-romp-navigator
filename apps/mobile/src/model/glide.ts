/** Where a camera looks: the truck's place and the way the view is turned. */
export type Pose = { lon: number; lat: number; bearing: number };

/** Past this the position jumped, as when a signal comes back, so sliding there would show a drive nobody made. */
const JUMP_DEGREES = 0.001;

const mix = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** Part of the way from one pose to the next, turning the short way around. */
export const glide = (from: Pose, to: Pose, share: number): Pose => {
  if (share >= 1 || isJump(from, to)) return to;
  const turn = ((to.bearing - from.bearing + 540) % 360) - 180;

  return {
    lon: mix(from.lon, to.lon, share),
    lat: mix(from.lat, to.lat, share),
    bearing: (from.bearing + turn * share + 360) % 360,
  };
};

const isJump = (from: Pose, to: Pose) =>
  Math.abs(to.lon - from.lon) > JUMP_DEGREES ||
  Math.abs(to.lat - from.lat) > JUMP_DEGREES;
