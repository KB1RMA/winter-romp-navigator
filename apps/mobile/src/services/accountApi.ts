import type {
  Access,
  Account,
  NotificationChanges,
  PendingUser,
  PushDevice,
  RegisteredUser,
  RegistrationDetails,
  RoleMember,
  Roles,
  SignInOptions,
  Vehicle,
} from '@romp/shared';
import { request } from './api';

const answer = (userId: string) =>
  `/admin/access-requests/${encodeURIComponent(userId)}`;

/** Requests about accounts. Every one with a token fails with a 401 once the sign-in has ended. */
export const accountApi = {
  signInOptions: () => request<SignInOptions>('GET', '/sign-in/options'),
  disconnect: (token: string, accountId: string) =>
    request<undefined>('POST', '/auth/unlink-account', {
      token,
      body: { accountId },
    }),
  removePasskey: (token: string, id: string) =>
    request<undefined>(
      'DELETE',
      `/account/passkeys/${encodeURIComponent(id)}`,
      {
        token,
      },
    ),
  access: () => request<Access>('GET', '/access'),

  account: (token: string) => request<Account>('GET', '/account', { token }),
  deleteAccount: (token: string) =>
    request<undefined>('DELETE', '/account', { token }),
  signOut: (token: string) =>
    request<undefined>('DELETE', '/account/session', { token }),
  claimDevice: (token: string, device: PushDevice) =>
    request<undefined>('PUT', '/account/device', { token, body: device }),
  saveVehicle: (token: string, vehicle: Vehicle) =>
    request<Account>('PUT', '/account/vehicle', { token, body: vehicle }),
  saveNotifications: (token: string, body: NotificationChanges) =>
    request<Account>('PUT', '/account/notifications', { token, body }),
  askForAccess: (token: string, body: { name: string; message: string }) =>
    request<Account>('PUT', '/account/access-request', { token, body }),

  users: (token: string) =>
    request<RegisteredUser[]>('GET', '/admin/users', { token }),
  roles: (token: string) => request<Roles>('GET', '/admin/roles', { token }),
  giveRole: (token: string, body: { email: string; role: string }) =>
    request<RoleMember>('POST', '/admin/roles/members', { token, body }),
  removeRole: (token: string, id: number) =>
    request<undefined>('DELETE', `/admin/roles/members/${id}`, { token }),
  accessRequests: (token: string) =>
    request<PendingUser[]>('GET', '/admin/access-requests', { token }),
  registrations: (token: string) =>
    request<RegistrationDetails[]>('GET', '/admin/registrations', { token }),
  approve: (token: string, userId: string, registrationId?: number) =>
    request<undefined>('POST', `${answer(userId)}/approve`, {
      token,
      body: registrationId === undefined ? {} : { registrationId },
    }),
  decline: (token: string, userId: string) =>
    request<undefined>('POST', `${answer(userId)}/decline`, { token }),
};
