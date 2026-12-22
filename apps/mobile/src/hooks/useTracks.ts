import { useEffect, useState } from 'react';
import type { SavedTrack } from '@/model/scoutTrack';
import { loadTracks, subscribeToTracks } from '@/storage/trackStore';

export const useTracks = () => {
  const [tracks, setTracks] = useState<SavedTrack[]>([]);
  useEffect(() => {
    const reload = () => {
      loadTracks()
        .then(setTracks)
        .catch((error: unknown) => {
          console.warn('Could not load tracks', error);
        });
    };

    reload();

    return subscribeToTracks(reload);
  }, []);

  return tracks;
};
