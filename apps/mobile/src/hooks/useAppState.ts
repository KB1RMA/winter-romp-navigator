import { useSyncExternalStore } from 'react';
import { getState, subscribeToState } from '@/storage/appState';

/** The saved state of this phone: profile, group membership, and what is switched on. */
export const useAppState = () =>
  useSyncExternalStore(subscribeToState, getState);
