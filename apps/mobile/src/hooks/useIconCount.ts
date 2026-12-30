import { isWaiting, type PendingUser } from '@romp/shared';
import { useEffect } from 'react';
import { showWaitingOnIcon } from '@/services/push';
import { useAccount, useManagesPeople } from './useAccount';

/**
 * Keeps the number on the app's icon in step with who is waiting. Follows every answer from the
 * server, even an unchanged one, because a notification may have changed the icon meanwhile.
 */
export const useIconCount = (requests: PendingUser[] | null) => {
  const managesPeople = useManagesPeople();
  const { account } = useAccount();
  // Without the notifications, nothing would keep the number current while the app is closed.
  const wanted =
    managesPeople && account?.notifications?.joinRequests !== false;

  useEffect(() => {
    // Not known yet, so what the last notification said still stands.
    if (wanted && requests === null) return;
    const waiting = wanted ? (requests ?? []).filter(isWaiting).length : 0;
    showWaitingOnIcon(waiting).catch(console.warn);
  }, [wanted, requests]);
};
