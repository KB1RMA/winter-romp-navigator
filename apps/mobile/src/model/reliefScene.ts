import type { PhotoYear } from '@/model/mapLayers';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { isRough, type Member } from '@romp/shared';
import { formatAge, type LngLat } from './geo.ts';
import type { NetworkTrail } from './network';
import { describePosition } from './sharing.ts';
import type { TrailProperties } from './trailMap';

/** What the 3D view looks at. */
export type ReliefView =
  | { kind: 'area' }
  | { kind: 'trail'; trailId: string }
  | {
      kind: 'follow';
      /** Null until the first position. */
      truck: ReliefTruck | null;
      northUp: boolean;
      /** The trail the truck is on. */
      trailId: string | null;
    };

/** What a tap on the 3D land landed on. */
export type ReliefHit = { trailId: string | null; obstacleId: string | null };

/** Where the camera looks, so the flat and 3D maps can stay on the same spot. */
export type ReliefCamera = {
  center: [number, number];
  zoom: number;
  bearing: number;
};

/** The sphere that turns the 3D view: where it goes, in points, and what it says. */
export type SpherePlace = {
  top: number;
  right: number;
  size: number;
  /** Across while it is touched. */
  grownSize: number;
  /** The way the truck points, or null when that is not known now. */
  course: number | null;
  /** The heading and which way is up, in words. */
  status: string;
  /** What a tap does while following or with north at the top. */
  pressHint: string;
};

/** The truck this device is in. */
export type ReliefTruck = {
  lon: number;
  lat: number;
  /** The way it points, or null until it has moved. */
  course: number | null;
  /** False once the position is too old or inaccurate to call current. */
  current: boolean;
};

/** Anyone else on the map. */
export type OtherTruck = {
  id: string;
  label: string;
  /** Labeled apart, so that it never takes the age down with it. Empty if unknown. */
  vehicle: string;
  lon: number;
  lat: number;
  simulated: boolean;
  stale: boolean;
  /** Too far off to tell which trail it is on. Drawn faded, and its label says how far. */
  rough: boolean;
};

/** Bundled files the 3D view asks for by name. */
export type ReliefFile =
  | 'heights'
  /** The downloaded map pack. Empty until there is one. */
  | 'map'
  | 'worker'
  | 'terrain'
  | `photo-${PhotoYear}`
  | 'photo-wide'
  | 'one-way'
  | 'glyphs/0-255'
  | 'glyphs/8192-8447';

/** What the app's 3D view asks for once there is a close-up. The web map gets it from the API itself. */
export type CloseUpFile = 'close-up-picture' | 'close-up-shapes';

/** How many times taller than real the hills are drawn. The land is gentle, so real height looks flat. */
export const HILL_SCALES = [1, 2, 3, 4, 5] as const;
export type HillScale = (typeof HILL_SCALES)[number];
export const DEFAULT_HILL_SCALE: HillScale = 3;

/** One step taller or flatter, stopping at either end. */
export const stepHillScale = (scale: HillScale, step: 1 | -1): HillScale =>
  HILL_SCALES[HILL_SCALES.indexOf(scale) + step] ?? scale;

export const nextHillScale = (scale: HillScale): HillScale =>
  HILL_SCALES[(HILL_SCALES.indexOf(scale) + 1) % HILL_SCALES.length] ?? 1;

/**
 * - `one-way`: settled, so arrows may show
 * - `unconfirmed`: something is known but not settled, or the trail may be gone. Shown as a question mark, never an arrow
 * - `none`: no map says anything
 */
export type DirectionMark = 'one-way' | 'unconfirmed' | 'none';

export const directionMark = (
  trail: Pick<TrailProperties, 'id' | 'direction' | 'unconfirmed'>,
  network: Pick<NetworkTrail, 'id' | 'oneWay'>[],
): DirectionMark => {
  if (trail.unconfirmed) return 'unconfirmed';
  if (network.some(({ id, oneWay }) => id === trail.id && oneWay !== null))
    return 'one-way';

  return trail.direction === 'unmarked' ? 'none' : 'unconfirmed';
};

export const markDirections = <
  Line extends Omit<LineString, 'coordinates'> & { coordinates: LngLat[] },
>(
  trails: FeatureCollection<Line, TrailProperties>,
  network: Pick<NetworkTrail, 'id' | 'oneWay'>[],
) => ({
  ...trails,
  features: trails.features.map((trail) => ({
    ...trail,
    properties: {
      ...trail.properties,
      mark: directionMark(trail.properties, network),
    },
  })),
});

/**
 * Leaves out the arrows of trails whose direction is not settled, which may point both ways. Every map draws only these.
 */
export const arrowsOfSettled = <
  Arrows extends FeatureCollection<Point, { trailId: string }>,
>(
  arrows: Arrows,
  network: Pick<NetworkTrail, 'id' | 'oneWay'>[],
): Arrows => ({
  ...arrows,
  features: arrows.features.filter(({ properties }) =>
    network.some(
      ({ id, oneWay }) => id === properties.trailId && oneWay !== null,
    ),
  ),
});

export const boundsOf = (
  line: LngLat[],
): [west: number, south: number, east: number, north: number] => {
  const lons = line.map(([lon]) => lon);
  const lats = line.map(([, lat]) => lat);

  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ];
};

const STALE_MS = 5 * 60_000;

/** Everyone who shares a position, each with its age, and its error unless that is small. */
export const otherTrucks = (members: Member[], now: number): OtherTruck[] =>
  members.flatMap(({ id, name, truck, simulated, position }) =>
    position
      ? [
          {
            id,
            label: `${name}\n${describePosition(position, now)}`,
            vehicle: truck,
            lon: position.lon,
            lat: position.lat,
            simulated,
            stale: now - position.at > STALE_MS,
            rough: isRough(position),
          },
        ]
      : [],
  );

export const practiceOthers = (
  trucks: { number: number; lon: number; lat: number }[],
  now: number,
): OtherTruck[] =>
  trucks.map(({ number, lon, lat }) => ({
    id: `practice-${String(number)}`,
    label: `Practice ${String(number)}\n${formatAge(now, now)}`,
    vehicle: '',
    lon,
    lat,
    simulated: true,
    stale: false,
    rough: false,
  }));

export const truckFeatures = (trucks: OtherTruck[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: trucks.map(({ lon, lat, id, ...properties }): Feature => ({
    type: 'Feature',
    properties: { id, ...properties },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  })),
});
