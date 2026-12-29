import { CODE_PATTERN } from '@romp/shared';

/** Older invites carried an event code after the group code, which is ignored. */
const INVITE = /^romp:\/\/join\/([^/?#]+)(?:\?event=[^&#]*)?$/;

/** The group code in a scanned QR code such as romp://join/ABC234. Null for anything else. */
export const parseInvite = (scanned: string): string | null => {
  const [, code = ''] = INVITE.exec(scanned) ?? [];

  return CODE_PATTERN.test(code) ? code : null;
};

/** Reads a code someone typed in, or says what is wrong with it. */
export const parseGroupCode = (typed: string): string => {
  const code = typed.trim().toUpperCase();
  if (!CODE_PATTERN.test(code))
    throw new Error(
      'Check the code: it has 6 characters, and never 0, O, 1, I, L or U.',
    );

  return code;
};
