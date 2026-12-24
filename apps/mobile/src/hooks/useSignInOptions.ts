import type { SignInOptions } from '@romp/shared';
import { accountActions } from '@/actions/accountActions';
import { useFresh } from './useFresh';

/** The ways to sign in this server is set up for. */
export const useSignInOptions = () =>
  useFresh<SignInOptions>(accountActions.signInOptions);
