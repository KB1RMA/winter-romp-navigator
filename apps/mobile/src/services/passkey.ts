import { Passkey } from 'react-native-passkey';
import type {
  PasskeyCreateRequest,
  PasskeyGetRequest,
} from 'react-native-passkey';

/** What the library rejects with, as far as we tell them apart. */
const PROBLEMS: Record<string, string> = {
  NoCredentials:
    'There is no passkey for No Whining on this device. Sign in another way, then add one on your Account screen.',
  CredentialAlreadyExists: 'This device already has a passkey for you.',
  // Mostly a build or a server that the domain does not vouch for.
  BadConfiguration: "Passkeys aren't set up for this app yet.",
  NotSupported: "This device can't use passkeys.",
  NoCreateOption:
    'Set up a screen lock and a password manager on this device first.',
};

const codeOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'error' in error
    ? String(error.error)
    : '';

/** Null if they closed the sheet, which is nothing to report. */
const unlessCancelled = <T>(asking: Promise<T>): Promise<T | null> =>
  asking.catch((error: unknown) => {
    const code = codeOf(error);
    if (code === 'UserCancelled') return null;
    console.warn('Passkey failed', error);
    throw new Error(
      PROBLEMS[code] ??
        'The passkey did not work. Try again, or sign in another way.',
      { cause: error },
    );
  });

/**
 * The system's own sheets for passkeys, which ask for a face, fingerprint or screen lock. The
 * requests come from the server and go to the system as they are.
 */
export const passkeys = {
  isSupported: () => Passkey.isSupported(),
  create: (request: unknown) =>
    unlessCancelled(Passkey.create(request as PasskeyCreateRequest)),
  get: (request: unknown) =>
    unlessCancelled(Passkey.get(request as PasskeyGetRequest)),
};
