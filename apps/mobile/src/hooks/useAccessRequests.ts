import type { PendingUser, RegistrationDetails } from '@romp/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { accountActions } from '@/actions/accountActions';
import { useLive } from './liveContext';
import { useManagesPeople } from './useAccount';
import { useFresh } from './useFresh';

/** For administrators: people who asked to join this year, checked again on coming into view. */
export const useAccessRequests = (): {
  data: PendingUser[] | null;
  problem: string | null;
} => {
  const { accessRequests, accessProblem, refreshAccessRequests } = useLive();
  const managesPeople = useManagesPeople();
  useFocusEffect(
    useCallback(() => {
      refreshAccessRequests();
    }, [refreshAccessRequests]),
  );

  return {
    data: accessRequests,
    // Or the screen would say it is loading something that is never asked for.
    problem: managesPeople ? accessProblem : 'Your account may not do this.',
  };
};

/** How many people are waiting for an answer. Zero for everyone but administrators. */
export const useWaitingCount = () =>
  useLive().accessRequests?.filter(({ status }) => status === 'pending')
    .length ?? 0;

/** For administrators: this year's registrations. */
export const useRegistrations = () =>
  useFresh<RegistrationDetails[]>(accountActions.registrations);
