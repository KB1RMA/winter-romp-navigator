import { router } from 'expo-router';
import { useEffect } from 'react';
import { onAccessRequestOpened } from '@/services/push';

/** Tapping the notice that someone asked to join opens the list of requests. */
export const useOpenRequests = (ready: boolean) => {
  useEffect(() => {
    if (!ready) return undefined;

    return onAccessRequestOpened(() => {
      router.push('/account/requests', { withAnchor: true });
    });
  }, [ready]);
};
