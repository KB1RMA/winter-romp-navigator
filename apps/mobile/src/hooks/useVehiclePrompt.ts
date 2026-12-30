import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { groupActions } from '@/actions/groupActions';
import { maySuggestVehicle } from '@/model/vehicle';
import { useAccount } from './useAccount';
import { useAppState } from './useAppState';
import { useHasMap } from './useHasMap';

/** Asks someone who has been let in what they drive, once, if their account does not say. */
export const useVehiclePrompt = (ready: boolean) => {
  const { account, allowed } = useAccount();
  const hasMap = useHasMap();
  const { vehicleAsked, sharingUntil, recordingId } = useAppState();
  const pathname = usePathname();
  // Undefined means an older server, which cannot keep it.
  // Someone waiting says it with their request. The map comes before this question.
  const due =
    ready && allowed && hasMap && account?.vehicle === null && !vehicleAsked;
  const resting = maySuggestVehicle(pathname, {
    sharing: sharingUntil !== null,
    recording: recordingId !== null,
  });

  useEffect(() => {
    if (!due || !resting) return;
    void groupActions.setVehicleAsked();
    // No anchor: Account is not put underneath, so closing returns them to where they were.
    router.push('/account/vehicle');
  }, [due, resting, pathname]);
};
