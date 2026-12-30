/** The signed-in account, loaded once and shared by every view that depends on it. */
import type { Account } from '@romp/shared';
import { createContext, use } from 'react';

type SharedAccount = {
  /** Undefined while asking, and null when nobody is signed in. */
  data: Account | null | undefined;
  error: unknown;
  reload: () => void;
};

export const AccountContext = createContext<SharedAccount | null>(null);
AccountContext.displayName = 'AccountContext';

export const useAccount = () => {
  const account = use(AccountContext);
  if (!account) throw new Error('useAccount must be used in AccountProvider');

  return account;
};
