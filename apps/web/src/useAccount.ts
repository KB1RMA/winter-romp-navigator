import type { Account } from '@romp/shared';
import { ApiError, call } from './api';
import { useResource } from './useResource';

/** The signed-in account: undefined while asking, null when nobody is signed in. */
export const useAccount = () =>
  useResource('account', () =>
    call<Account>('GET', '/account').catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }),
  );
