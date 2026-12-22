/**
 * What the map in the driving view shows, and how fingers change it.
 *
 * Pinching only changes how close the map is, and tilting how flat it lies. Any other movement stops following the
 * truck, so the driver can look around. Once the truck drives on, a map nobody is touching goes back to it: a stray glove fixes itself.
 */
import { distanceMeters, type LngLat } from './geo.ts';
import { angleBetween, type Fix } from './trailMatch.ts';

/** What the camera sees. */
export type Sight = {
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
};

/** What the camera saw when fingers first moved it, and what it sees now. */
export type Gesture = { start: Sight; latest: Sight };

/** Which way is up: where the truck is heading, or north. */
export type MapUp = 'heading' | 'north';

export type DriveView = {
  /** Following the truck, looking around, or showing the whole event area. */
  mode: 'following' | 'looking' | 'area';
  zoom: number;
  /** Each way up keeps its own tilt. */
  pitch: Record<MapUp, number>;
  /** Whether someone moved the whole-area view since asking for it. Then nothing may put it back. */
  adjusted: boolean;
  /** Whether fingers are on the map now. */
  touching: boolean;
  /** When and where the truck was at the last touch. */
  touched: { at: number; fix: Fix | null };
};

export const MIN_ZOOM = 11;
export const MAX_ZOOM = 19;
/** Long enough to read the map between touches. */
export const RETURN_MS = 10_000;
/** Far enough that GPS drift or a slide back does not count as driving on. */
const RETURN_M = 15;
const MOVING_MPS = 0.5;
/** Less than these is a tap, a bump or an untidy pinch. */
const MOVED_POINTS = 12;
const ZOOMED = 0.1;
const TURNED_DEGREES = 20;
const TILTED_DEGREES = 3;

const WORLD_M = 40_075_017;
const TILE_POINTS = 512;

export const startView = (zoom: number): DriveView => ({
  mode: 'following',
  zoom,
  // Tilted shows more of what is ahead. North up, ahead can be any way, so it lies flat like a paper map.
  pitch: { heading: 55, north: 0 },
  adjusted: false,
  touching: false,
  touched: { at: 0, fix: null },
});

/**
 * What the fingers did, judged by what the map did. Counting fingers does not work: over the map, iOS only tells the
 * app about one of them.
 */
export const readGesture = ({
  start,
  latest,
}: Gesture): 'tap' | 'zoom' | 'tilt' | 'look' => {
  if (angleBetween(start.bearing, latest.bearing) > TURNED_DEGREES)
    return 'look';
  // Before the rest: pinching also slides the map toward the fingers, and the map lies flatter from farther away.
  if (Math.abs(latest.zoom - start.zoom) > ZOOMED) return 'zoom';
  if (Math.abs(latest.pitch - start.pitch) > TILTED_DEGREES) return 'tilt';
  const metersPerPoint =
    (WORLD_M * Math.cos((latest.center[1] * Math.PI) / 180)) /
    (TILE_POINTS * 2 ** latest.zoom);

  return distanceMeters(start.center, latest.center) / metersPerPoint >
    MOVED_POINTS
    ? 'look'
    : 'tap';
};

export const touchView = (
  view: DriveView,
  at: number,
  fix: Fix | null,
): DriveView => ({ ...view, touching: true, touched: { at, fix } });

export const releaseView = (
  view: DriveView,
  gesture: Gesture | null,
  up: MapUp,
  at: number,
  fix: Fix | null,
): DriveView => {
  const released = { ...view, touching: false, touched: { at, fix } };
  if (view.mode === 'area' && gesture) return { ...released, adjusted: true };
  // Before the first position there is nothing to stop following.
  if (view.mode !== 'following' || !gesture || !fix) return released;
  const did = readGesture(gesture);
  if (did === 'look') return { ...released, mode: 'looking' };

  if (did === 'zoom') return { ...released, zoom: gesture.latest.zoom };

  return did === 'tilt'
    ? { ...released, pitch: { ...view.pitch, [up]: gesture.latest.pitch } }
    : released;
};

/**
 * How far to turn something on the screen so it lines up with a direction on the tilted map, where 0 is up. Tilting
 * squeezes the map from top to bottom, so directions spread out sideways.
 */
export const angleOnScreen = (
  direction: number,
  { bearing, pitch }: Pick<Sight, 'bearing' | 'pitch'>,
) => {
  const radians = ((direction - bearing) * Math.PI) / 180;

  return (
    (Math.atan2(
      Math.sin(radians),
      Math.cos(radians) * Math.cos((pitch * Math.PI) / 180),
    ) *
      180) /
    Math.PI
  );
};

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** "NE", or null when the heading is not known now. An old one could be wrong by any amount. */
export const headingLetters = (course: number | null, current: boolean) =>
  course === null || !current
    ? null
    : (POINTS[Math.round((((course % 360) + 360) % 360) / 45) % 8] ?? null);

/**
 * Whether the map should go back to the truck by itself: untouched for a while, and the truck has driven on.
 *
 * Something resting on the screen counts as untouched, since `touched` only moves on with the fingers.
 */
export const shouldReturn = (
  { mode, touching, touched }: DriveView,
  fix: Fix | null,
  current: boolean,
  now: number,
) => {
  if (mode === 'area' || (mode === 'following' && !touching)) return false;
  if (!current || !fix || now - touched.at < RETURN_MS) return false;
  if (fix.speed !== null && fix.speed < MOVING_MPS) return false;
  if (!touched.fix) return true;

  return (
    distanceMeters([touched.fix.lon, touched.fix.lat], [fix.lon, fix.lat]) >=
    Math.max(RETURN_M, fix.accuracy ?? 0)
  );
};
