import { router } from 'expo-router';
import { useEffect } from 'react';
import { accountActions } from '@/actions/accountActions';
import { onNoticeOpened, onNoticeReceived } from '@/services/push';

/** Until this answers, the app still believes they are waiting. */
const checkAccount = () => {
  accountActions.refresh().catch(console.log);
};

/**
 * Follows a tapped notice: a request to join opens the list of them, and being let in opens the
 * map download.
 */
export const useOpenNotices = (ready: boolean) => {
  useEffect(() => {
    if (!ready) return undefined;

    const stopReceiving = onNoticeReceived('approved', checkAccount);
    const stopOpening = onNoticeOpened((topic) => {
      if (topic === 'access-request') {
        router.push('/organizer/requests', { withAnchor: true });

        return;
      }

      checkAccount();
      // The account screens are a modal, which this would open inside of.
      if (router.canDismiss()) router.dismissAll();
      router.push('/get-map', { withAnchor: true });
    });

    return () => {
      stopReceiving();
      stopOpening();
    };
  }, [ready]);
};
