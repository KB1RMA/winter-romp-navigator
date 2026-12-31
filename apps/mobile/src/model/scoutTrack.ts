import type { TrackDetails } from '@romp/shared';
import type { TrackPoint } from './gpx';

export type ScoutTrack = TrackDetails & { id: string; startedAt: number };
export type SavedTrack = ScoutTrack & { points: TrackPoint[] };
