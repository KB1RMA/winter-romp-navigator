/**
 * A phone's passkey, in software, so the server has real signatures to check. It answers as
 * WebAuthn says an authenticator does, with no attestation.
 */

const encoder = new TextEncoder();

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const join = (...parts: ArrayLike<number>[]) =>
  Uint8Array.from(parts.flatMap((part) => Array.from(part)));

// As much of CBOR as an attestation needs.
const head = (major: number, length: number) =>
  length < 24
    ? [(major << 5) | length]
    : length < 256
      ? [(major << 5) | 24, length]
      : [(major << 5) | 25, length >> 8, length & 255];
const bytes = (value: Uint8Array) => join(head(2, value.length), value);
const text = (value: string) =>
  join(head(3, value.length), encoder.encode(value));
const int = (value: number) =>
  value < 0 ? head(1, -1 - value) : head(0, value);
const map = (entries: [ArrayLike<number>, ArrayLike<number>][]) =>
  join(head(5, entries.length), ...entries.flat());

/** Present, and checked with a face, finger or screen lock. */
const PRESENT = 0x01;
const VERIFIED = 0x04;
const HAS_KEY = 0x40;

export type Ceremony = {
  challenge: string;
  rpId: string;
  origin: string;
  /** False for a phone that only saw a tap. */
  verified?: boolean;
};

const sha256 = async (value: string | Uint8Array) =>
  new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      typeof value === 'string' ? encoder.encode(value) : value,
    ),
  );

const clientData = (type: string, { challenge, origin }: Ceremony) =>
  encoder.encode(JSON.stringify({ type, challenge, origin }));

const authenticatorData = async (
  { rpId, verified = true }: Ceremony,
  flags: number,
  attested: ArrayLike<number> = [],
) =>
  join(
    await sha256(rpId),
    [flags | PRESENT | (verified ? VERIFIED : 0)],
    [0, 0, 0, 0],
    attested,
  );

/** ECDSA signatures come from WebCrypto as two numbers, and WebAuthn wants them in DER. */
const der = (raw: Uint8Array) => {
  const number = (part: Uint8Array) => {
    const trimmed = part.slice(part.findIndex((byte) => byte !== 0));
    const value = (trimmed[0] ?? 0) & 0x80 ? join([0], trimmed) : trimmed;

    return join([0x02, value.length], value);
  };

  const body = join(number(raw.slice(0, 32)), number(raw.slice(32)));

  return join([0x30, body.length], body);
};

export const newPasskey = async () => {
  const keys = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const point = new Uint8Array(
    (await crypto.subtle.exportKey('raw', keys.publicKey)) as ArrayBuffer,
  );
  const credential = crypto.getRandomValues(new Uint8Array(32));
  const id = base64url(credential);
  const publicKey = map([
    [int(1), int(2)],
    [int(3), int(-7)],
    [int(-1), int(1)],
    [int(-2), bytes(point.slice(1, 33))],
    [int(-3), bytes(point.slice(33))],
  ]);
  const answer = (response: object) => ({
    response: {
      id,
      rawId: id,
      type: 'public-key',
      clientExtensionResults: {},
      response,
    },
  });

  return {
    id,
    create: async (ceremony: Ceremony) => {
      const data = await authenticatorData(
        ceremony,
        HAS_KEY,
        join(new Uint8Array(16), [0, credential.length], credential, publicKey),
      );

      return answer({
        clientDataJSON: base64url(clientData('webauthn.create', ceremony)),
        attestationObject: base64url(
          map([
            [text('fmt'), text('none')],
            [text('attStmt'), map([])],
            [text('authData'), bytes(data)],
          ]),
        ),
        transports: ['internal'],
      });
    },
    get: async (ceremony: Ceremony) => {
      const client = clientData('webauthn.get', ceremony);
      const data = await authenticatorData(ceremony, 0);
      const signature = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        keys.privateKey,
        join(data, await sha256(client)),
      );

      return answer({
        clientDataJSON: base64url(client),
        authenticatorData: base64url(data),
        signature: base64url(der(new Uint8Array(signature))),
      });
    },
  };
};
