import { isWaiting, type PendingUser } from '@romp/shared';
import { useEffect } from 'react';
import { showWaitingOnIcon } from '@/services/push';
import { useAccount, useManagesPeople } from './useAccount';
import { useForeground } from './useForeground';

/**
 * Keeps the number on the app's icon in step with who is waiting. Follows every answer from the
 * server, even an unchanged one, because a notification may have changed the icon meanwhile.
 */
export const useIconCount = (requests: PendingUser[] | null) => {
  const managesPeople = useManagesPeople();
  const { account } = useAccount();
  const foreground = useForeground();
  // Without the notifications, nothing would keep the number current while the app is closed.
  const wanted =
    managesPeople && account?.notifications?.joinRequests !== false;

  useEffect(() => {
    // Until the server answers, what the last notification said still stands.
    if (wanted && requests)
      showWaitingOnIcon(requests.filter(isWaiting).length).catch(console.warn);
  }, [wanted, requests]);

  // Again each time the app is opened, in case a late notification put a number back.
  const clears = !wanted && foreground;
  useEffect(() => {
    if (clears) showWaitingOnIcon(0).catch(console.warn);
  }, [clears]);
};
