import type { FeatureCollection, LineString, Point } from 'geojson';
import bounds from '@/data/aerial-bounds.json';
import generated from '@/data/trails.generated.json';
import type { LngLat } from './geo';

export type TrailProperties = {
  id: string;
  name: string;
  notes: string;
  /** One-way in the current map's own notes, so arrows follow the line. */
  oneWay: boolean;
  /** `disputed`: marked one-way in 2021 but driven the other way since. */
  direction: 'one-way' | 'mixed' | 'disputed' | 'unmarked';
  frozenOnly: boolean;
  /** Only on the older map, so it may be gone. */
  unconfirmed: boolean;
  /** For unconfirmed trails, the last year's map that had it. */
  lastSeen?: number | null;
  difficulty: 'easy' | 'moderate' | 'hard' | null;
  color: string;
  /** The yearly maps that had it, oldest first. */
  mapYears: number[];
  /** Other names the same line went by on those maps. */
  formerNames: string[];
  /** The maps on which it had moved. */
  rerouted: number[];
};
export type PlaceProperties = {
  id: string;
  name: string;
  notes: string;
  unconfirmed: boolean;
};

export const trails = generated.trails as unknown as FeatureCollection<
  Omit<LineString, 'coordinates'> & { coordinates: LngLat[] },
  TrailProperties
>;
export const places = generated.places as unknown as FeatureCollection<
  Omit<Point, 'coordinates'> & { coordinates: LngLat },
  PlaceProperties
>;

/** One-way markers, turned to point along their trail. */
export const arrows = generated.arrows as unknown as FeatureCollection<
  Point,
  { trailId: string; bearing: number }
>;

type Corners = [LngLat, LngLat, LngLat, LngLat];
const corners = ({ west, south, east, north }: typeof bounds.wide): Corners => [
  [west, north],
  [east, north],
  [east, south],
  [west, south],
];
export const aerialCorners = {
  /** Sharp, covering the main trail network. */
  detail: corners(bounds.detail),
  /** Coarser, reaching out to the trails west of the river. */
  wide: corners(bounds.wide),
};

const points = trails.features
  .filter(({ properties }) => !properties.unconfirmed)
  .flatMap(({ geometry }) => geometry.coordinates);
const lons = points.map(([lon]) => lon);
const lats = points.map(([, lat]) => lat);
export const trailBounds: [number, number, number, number] = [
  Math.min(...lons),
  Math.min(...lats),
  Math.max(...lons),
  Math.max(...lats),
];
