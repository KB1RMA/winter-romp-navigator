import type { Account, ProfileFields } from '@romp/shared';
import { draftFromRegistration, draftVehicle } from './vehicle.ts';

/** Starts the form that asks to join from an earlier request, or else the name they go by. */
export const draftProfile = (
  { request, vehicle }: Pick<Account, 'request' | 'vehicle'>,
  name: string,
): ProfileFields => ({
  name: request?.name || name,
  attending: request?.attending ?? '',
  registeredAs: request?.registeredAs ?? '',
  vehicle: vehicle ? draftVehicle(vehicle) : draftFromRegistration(''),
  message: request?.message ?? '',
});
