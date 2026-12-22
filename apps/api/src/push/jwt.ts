const encoder = new TextEncoder();

const base64Url = (bytes: Uint8Array) =>
  bytes.toBase64({ alphabet: 'base64url', omitPadding: true });

const encodeJson = (value: object) =>
  base64Url(encoder.encode(JSON.stringify(value)));

const ALGORITHMS = {
  ES256: {
    key: { name: 'ECDSA', namedCurve: 'P-256' },
    sign: { name: 'ECDSA', hash: 'SHA-256' },
  },
  RS256: {
    key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    sign: { name: 'RSASSA-PKCS1-v1_5' },
  },
};

const keyBytes = (pem: string) =>
  Uint8Array.fromBase64(pem.replace(/-----[^-]+-----|\s/g, ''));

/** Signs a JSON Web Token with a PKCS #8 key, the format Apple and Google both hand out. */
export const signJwt = async (
  alg: keyof typeof ALGORITHMS,
  pem: string,
  header: object,
  claims: object,
) => {
  const algorithm = ALGORITHMS[alg];
  const key = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes(pem),
    algorithm.key,
    false,
    ['sign'],
  );
  const unsigned = `${encodeJson({ alg, ...header })}.${encodeJson(claims)}`;
  const signature = await crypto.subtle.sign(
    algorithm.sign,
    key,
    encoder.encode(unsigned),
  );

  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
};
