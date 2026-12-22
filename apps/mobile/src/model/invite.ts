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
