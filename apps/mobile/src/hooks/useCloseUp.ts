import { useSyncExternalStore } from 'react';
import {
  closeUpPictureUrl,
  getCloseUpState,
  subscribeToCloseUp,
} from '@/storage/closeUpStore';

/** The drone close-up on this device, if any, and how getting it is going. */
export const useCloseUp = () => {
  const { saved, syncing, problem } = useSyncExternalStore(
    subscribeToCloseUp,
    getCloseUpState,
  );

  return {
    closeUp: saved && { ...saved, url: closeUpPictureUrl(saved) },
    syncing,
    problem,
  };
};
