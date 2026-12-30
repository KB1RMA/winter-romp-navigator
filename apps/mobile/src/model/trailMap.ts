import type { FeatureCollection, LineString, Point } from 'geojson';
import bounds from '@/data/aerial-bounds.json';
import type { LngLat } from './geo';

export type TrailProperties = {
  id: string;
  name: string;
  notes: string;
  /** One-way in the current map's own notes or its list of directions, so arrows follow the line. */
  oneWay: boolean;
  /** `disputed`: listed as not settled, or marked one-way in 2021 but driven the other way since. */
  direction: 'one-way' | 'mixed' | 'disputed' | 'unmarked';
  frozenOnly: boolean;
  /** Only on the older map, so it may be gone. */
  unconfirmed: boolean;
  /** For a stretch with a warning of its own, the trail it is on. */
  partOf?: string;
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

export type Trails = FeatureCollection<
  Omit<LineString, 'coordinates'> & { coordinates: LngLat[] },
  TrailProperties
>;
export type Places = FeatureCollection<
  Omit<Point, 'coordinates'> & { coordinates: LngLat },
  PlaceProperties
>;
/** One-way markers, turned to point along their trail. */
export type Arrows = FeatureCollection<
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

/** Where the photos are sharp: what a map shows while there are no trails to fit. */
export const photoBounds: [number, number, number, number] = [
  bounds.detail.west,
  bounds.detail.south,
  bounds.detail.east,
  bounds.detail.north,
];
