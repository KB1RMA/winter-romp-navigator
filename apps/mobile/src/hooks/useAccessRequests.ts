import type { PendingUser, RegistrationDetails } from '@romp/shared';
import { accountActions } from '@/actions/accountActions';
import { useFresh } from './useFresh';

/** For administrators: people who asked to join this year. */
export const useAccessRequests = () =>
  useFresh<PendingUser[]>(accountActions.accessRequests);

/** For administrators: this year's registrations. */
export const useRegistrations = () =>
  useFresh<RegistrationDetails[]>(accountActions.registrations);
