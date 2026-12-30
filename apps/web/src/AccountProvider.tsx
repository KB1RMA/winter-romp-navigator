import type { Account } from '@romp/shared';
import { type ReactNode, useEffect, useMemo } from 'react';
import { ApiError, call } from './api';
import { AccountContext } from './useAccount';
import { useResource } from './useResource';

const RETRY_MS = 10_000;

const load = () =>
  call<Account>('GET', '/account').catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  });

export const AccountProvider = ({ children }: { children: ReactNode }) => {
  const { data, error, reload } = useResource('account', load);

  // The menu is always there, so nothing else would ask again once the signal is back.
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(reload, RETRY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [error, reload]);

  // Someone may have signed out, or in as someone else, in another tab.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') reload();
    };

    document.addEventListener('visibilitychange', check);

    return () => {
      document.removeEventListener('visibilitychange', check);
    };
  }, [reload]);

  const account = useMemo(
    () => ({ data, error, reload }),
    [data, error, reload],
  );

  return <AccountContext value={account}>{children}</AccountContext>;
};
