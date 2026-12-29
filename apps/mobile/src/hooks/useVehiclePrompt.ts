import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { groupActions } from '@/actions/groupActions';
import { useAccount } from './useAccount';
import { useAppState } from './useAppState';

/** Screens to leave alone: the sign-in closes itself, and nobody is interrupted while driving. */
const BUSY = ['/account/sign-in', '/account/vehicle', '/drive', '/relief'];

/** Asks someone who has signed in what they drive, once, if their account does not say. */
export const useVehiclePrompt = (ready: boolean) => {
  const { account, signedIn } = useAccount();
  const { vehicleAsked } = useAppState();
  const pathname = usePathname();
  // Undefined means an older server, which cannot keep it.
  const due = ready && signedIn && account?.vehicle === null && !vehicleAsked;

  useEffect(() => {
    if (!due || BUSY.includes(pathname)) return;
    void groupActions.setVehicleAsked();
    router.push('/account/vehicle', {
      withAnchor: !pathname.startsWith('/account'),
    });
  }, [due, pathname]);
};
