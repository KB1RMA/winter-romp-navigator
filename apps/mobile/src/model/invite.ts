import { CODE_PATTERN } from '@romp/shared';

/** Older invites carried an event code after the group code, which is ignored. */
const INVITE = /^romp:\/\/join\/([^/?#]+)(?:\?event=[^&#]*)?$/;

/** The group code in a scanned QR code such as romp://join/ABC234. Null for anything else. */
export const parseInvite = (scanned: string): string | null => {
  const [, code = ''] = INVITE.exec(scanned) ?? [];

  return CODE_PATTERN.test(code) ? code : null;
};
