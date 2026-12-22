import type { FeatureCollection, LineString } from 'geojson';
import contourLines from '@/data/contours.json';
import streamLines from '@/data/streams.json';

/** Every 10 ft; `index` marks every 50 ft. */
export const contours = contourLines as unknown as FeatureCollection<
  LineString,
  { ft: number; index: boolean }
>;

/** `lidar` channels are where water should collect, not surveyed streams. */
export const streams = streamLines as unknown as FeatureCollection<
  LineString,
  { source: 'usgs' | 'lidar'; kind: string; name: string | null }
>;
