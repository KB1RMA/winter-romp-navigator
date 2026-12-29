import type { RegisteredUser, Roles } from '@romp/shared';
import { accountActions } from '@/actions/accountActions';
import { useFresh } from './useFresh';

/** For administrators: everyone with an account. */
export const useUsers = () => useFresh<RegisteredUser[]>(accountActions.users);

/** For administrators: the roles there are, and who has them. */
export const useRoles = () => useFresh<Roles>(accountActions.roles);
