import type { TrackPoint } from './gpx';

export type ScoutTrack = {
  id: string;
  name: string;
  oneWay: boolean;
  difficulty: 'easy' | 'moderate' | 'hard' | null;
  notes: string;
  startedAt: number;
};
export type SavedTrack = ScoutTrack & { points: TrackPoint[] };
