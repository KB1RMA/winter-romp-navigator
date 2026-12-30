import {
  type PendingUser,
  REGISTERED_AS_LABELS,
  type RegisteredUser,
} from '@romp/shared';
import { words } from './registrationSearch.ts';

const describe = ({ name, email, vehicles, roles }: RegisteredUser) =>
  [name, email, ...vehicles, ...roles.map(({ role }) => role)]
    .join(' ')
    .toLowerCase();

/** Those with every word typed, in their name, address, vehicles or role. */
export const findUsers = (users: RegisteredUser[], typed: string) => {
  const wanted = words(typed);

  return users.filter((user) =>
    wanted.every((word) => describe(user).includes(word)),
  );
};

/** What to call someone: their name, or else their address. */
export const userName = ({ name, email }: RegisteredUser) =>
  name || (email ?? 'No email address');

const ROLE_NAMES: Record<string, string> = {
  admin: 'Administrator',
  moderator: 'Moderator',
};

export const roleName = (id: string) => ROLE_NAMES[id] ?? id;

/** Their roles, or else whether they are in yet. */
export const standing = ({ name, roles, status }: RegisteredUser) =>
  roles.map(({ role }) => roleName(role)).join(', ') ||
  {
    approved: 'Approved',
    pending: name ? 'Waiting' : 'Has not asked to join',
    declined: 'Declined',
  }[status];

export const waitingLabel = (count: number) =>
  count === 1
    ? '1 person waiting to be approved'
    : `${count} people waiting to be approved`;

/** How a request says someone comes to be at the event, e.g. "Riding with Pat Lee". */
export const attendance = ({
  attending,
  registeredAs,
}: Pick<PendingUser, 'attending' | 'registeredAs'>) =>
  attending
    ? `${REGISTERED_AS_LABELS[attending]} ${registeredAs ?? ''}`.trim()
    : null;
