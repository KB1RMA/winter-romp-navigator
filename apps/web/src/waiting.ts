/** Requests to join, shared by every view that says someone is waiting. */
import type { PendingUser } from '@romp/shared';
import { createContext, use } from 'react';

export type Waiting = {
  /** Undefined while asking, and empty for everyone who does not answer requests. */
  requests: PendingUser[] | undefined;
  error: unknown;
  reload: () => void;
  /** How many have no answer yet. */
  count: number;
};

export const WaitingContext = createContext<Waiting | null>(null);
WaitingContext.displayName = 'WaitingContext';

export const useWaiting = () => {
  const waiting = use(WaitingContext);
  if (!waiting) throw new Error('useWaiting must be used in WaitingProvider');

  return waiting;
};
