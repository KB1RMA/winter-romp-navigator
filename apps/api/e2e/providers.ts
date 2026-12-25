// Stands in for Apple, Google and Facebook, down to the signatures, so that tests go through
// the same code as real sign-ins. Only tests import this: see docs/accounts.md > Testing.
import type { Provider } from '@romp/shared';

/** What a provider says about someone. The first three are what our own code decides by. */
export type Claims = {
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  hd?: string;
};

type Grant = {
  claims: Claims;
  clientId: string;
  redirectUri: string;
  challenge: string | null;
};

const ISSUERS: Record<Provider, string> = {
  apple: 'https://appleid.apple.com',
  google: 'https://accounts.google.com',
  facebook: 'https://www.facebook.com',
};
/** Where each provider asks people whether they want to sign in. */
export const AUTHORIZE_URLS: Record<Provider, string> = {
  apple: 'https://appleid.apple.com/auth/authorize',
  google: 'https://accounts.google.com/o/oauth2/v2/auth',
  facebook: 'https://www.facebook.com/v24.0/dialog/oauth',
};
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const KEY_ID = 'fake-key';

const encoder = new TextEncoder();
const base64Url = (bytes: Uint8Array) =>
  bytes.toBase64({ alphabet: 'base64url', omitPadding: true });
const encode = (value: unknown) =>
  base64Url(encoder.encode(JSON.stringify(value)));
const readGrant = (value: string) =>
  JSON.parse(
    new TextDecoder().decode(
      Uint8Array.fromBase64(value, { alphabet: 'base64url' }),
    ),
  ) as Grant;

const newKeys = async () => {
  const keys = (await crypto.subtle.generateKey(
    { ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;

  return {
    privateKey: keys.privateKey,
    jwk: {
      ...((await crypto.subtle.exportKey('jwk', keys.publicKey)) as JsonWebKey),
      kid: KEY_ID,
      alg: 'RS256',
      use: 'sig',
    },
  };
};

const signToken = async (key: CryptoKey, claims: object) => {
  const unsigned = `${encode({ alg: 'RS256', kid: KEY_ID })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign(
    RSA,
    key,
    encoder.encode(unsigned),
  );

  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
};

/** What a provider sends back with someone who agreed. One-time, like the real ones. */
export const codeFor = (authorizeUrl: string, claims: Claims) => {
  const { searchParams } = new URL(authorizeUrl);

  return encode({
    claims,
    clientId: searchParams.get('client_id') ?? '',
    redirectUri: searchParams.get('redirect_uri') ?? '',
    challenge: searchParams.get('code_challenge'),
    once: crypto.randomUUID(),
  });
};

const challengeOf = async (verifier: string) =>
  base64Url(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', encoder.encode(verifier)),
    ),
  );

const refuse = (error: string) => Response.json({ error }, { status: 400 });

/** Answers requests our server makes to the providers, or returns null for any other. */
export const fakeProviders = (
  onRequest: (request: Request) => void = () => undefined,
) => {
  const keys = newKeys();
  const used = new Set<string>();

  const exchange = async (provider: Provider, request: Request) => {
    const form = new URLSearchParams(await request.text());
    const code = form.get('code') ?? '';
    const grant = readGrant(code);
    if (used.has(code)) return refuse('invalid_grant');
    used.add(code);
    if (
      form.get('client_id') !== grant.clientId ||
      form.get('redirect_uri') !== grant.redirectUri ||
      !form.get('client_secret')
    )
      return refuse('invalid_client');
    // Facebook's own library flow does without it.
    if (
      grant.challenge &&
      grant.challenge !== (await challengeOf(form.get('code_verifier') ?? ''))
    )
      return refuse('invalid_grant');
    if (provider === 'facebook')
      return Response.json({
        access_token: `facebook-access.${encode(grant)}`,
        token_type: 'bearer',
        expires_in: 3600,
      });
    const now = Math.floor(Date.now() / 1000);

    return Response.json({
      access_token: `${provider}-access`,
      refresh_token: `${provider}-refresh`,
      token_type: 'bearer',
      expires_in: 3600,
      id_token: await signToken((await keys).privateKey, {
        ...grant.claims,
        iss: ISSUERS[provider],
        aud: grant.clientId,
        iat: now,
        exp: now + 600,
      }),
    });
  };

  const facebookGrant = (token: string | null | undefined) =>
    readGrant(token?.split('facebook-access.')[1] ?? '');

  return async (request: Request): Promise<Response | null> => {
    const { origin, pathname, searchParams } = new URL(request.url);
    const at = (url: string) => `${origin}${pathname}` === url;
    const known = [
      'https://appleid.apple.com',
      'https://oauth2.googleapis.com',
      'https://www.googleapis.com',
      'https://graph.facebook.com',
    ].includes(origin);
    if (!known) return null;
    onRequest(request.clone());

    if (at('https://appleid.apple.com/auth/keys'))
      return Response.json({ keys: [(await keys).jwk] });
    if (at('https://www.googleapis.com/oauth2/v3/certs'))
      return Response.json({ keys: [(await keys).jwk] });
    if (at('https://appleid.apple.com/auth/token'))
      return exchange('apple', request);
    if (at('https://oauth2.googleapis.com/token'))
      return exchange('google', request);
    if (at('https://graph.facebook.com/v24.0/oauth/access_token'))
      return exchange('facebook', request);
    if (at('https://appleid.apple.com/auth/revoke')) return new Response();

    if (at('https://graph.facebook.com/debug_token')) {
      const { clientId, claims } = facebookGrant(
        searchParams.get('input_token'),
      );

      return Response.json({
        data: { is_valid: true, app_id: clientId, user_id: claims.sub },
      });
    }

    if (at('https://graph.facebook.com/me')) {
      const { claims } = facebookGrant(request.headers.get('authorization'));

      return Response.json({
        id: claims.sub,
        name: 'Someone',
        email: claims.email,
        picture: { data: { url: 'https://example.com/face.jpg' } },
      });
    }

    if (request.method === 'DELETE' && pathname.endsWith('/permissions'))
      return Response.json({ success: true });

    return new Response('Not a request we know', { status: 404 });
  };
};
