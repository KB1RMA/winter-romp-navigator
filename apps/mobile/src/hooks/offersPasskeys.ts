import type { SignInOptions } from '@romp/shared';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { canUsePasskeys } from '@/model/passkeys';
import { BASE } from '@/services/api';
import { passkeys } from '@/services/passkey';

/** Whether to offer passkeys, given what the server says it can do. */
export const offersPasskeys = (options: SignInOptions | null) =>
  passkeys.isSupported() &&
  canUsePasskeys({
    platform: Platform.OS,
    server: options?.passkeys ?? [],
    associatedDomains: Constants.expoConfig?.ios?.associatedDomains ?? [],
    api: BASE,
  });
