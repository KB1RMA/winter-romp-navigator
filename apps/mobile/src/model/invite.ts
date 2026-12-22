import { CODE_PATTERN } from '@romp/shared';

export type Invite = { code: string; eventCode: string };

const INVITE = /^romp:\/\/join\/([^/?#]+)\?event=([^&#]+)$/;
/** The event code travels in a request header, which allows only these. */
const PRINTABLE = /^[\x20-\x7e]{1,100}$/;

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
};

/** Reads a scanned QR code such as romp://join/ABC234?event=CODE. Null for anything else. */
export const parseInvite = (scanned: string): Invite | null => {
  const [, code = '', event = ''] = INVITE.exec(scanned) ?? [];
  const eventCode = decode(event).trim();

  return CODE_PATTERN.test(code) && PRINTABLE.test(eventCode)
    ? { code, eventCode }
    : null;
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
