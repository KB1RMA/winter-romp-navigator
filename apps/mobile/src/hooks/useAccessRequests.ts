import type { PendingUser, RegistrationDetails } from '@romp/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { accountActions } from '@/actions/accountActions';

/** Loads each time its screen comes into view, so an answer given on another screen shows. */
const useFresh = <T>(load: () => Promise<T>) => {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      load()
        .then((next) => {
          setData(next);
          setProblem(null);
        })
        .catch((error: unknown) => {
          setProblem(
            error instanceof Error ? error.message : 'Something went wrong',
          );
        });
    }, [load]),
  );

  return { data, problem };
};

/** For administrators: people who asked to join this year. */
export const useAccessRequests = () =>
  useFresh<PendingUser[]>(accountActions.accessRequests);

/** For administrators: this year's registrations. */
export const useRegistrations = () =>
  useFresh<RegistrationDetails[]>(accountActions.registrations);
