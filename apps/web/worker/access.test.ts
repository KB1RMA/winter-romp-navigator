import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPair, SignJWT } from 'jose';
import { signedIn } from './access.ts';
import worker from './index.ts';

const settings = {
  teamDomain: 'https://team.cloudflareaccess.com',
  audience: 'this-app',
};
const access = await generateKeyPair('RS256');
const stranger = await generateKeyPair('RS256');
const keys = () => Promise.resolve(access.publicKey);

const token = (
  { teamDomain, audience } = settings,
  key = access.privateKey,
  expires = '5m',
) =>
  new SignJWT({ email: 'someone@example.com' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(teamDomain)
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(key);

const request = (jwt?: string) =>
  new Request('https://map.example.com/', {
    headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {},
  });

test('lets in a token Access signed for this application', async () => {
  assert.equal(await signedIn(request(await token()), settings, keys), true);
});

test('refuses everyone else', async () => {
  const refused = [
    undefined,
    'not-a-token',
    await token(settings, stranger.privateKey),
    await token({ ...settings, audience: 'another-app' }),
    await token({ ...settings, teamDomain: 'https://other.example.com' }),
    await token(settings, access.privateKey, '-1m'),
  ];
  const results = await Promise.all(
    refused.map((jwt) => signedIn(request(jwt), settings, keys)),
  );
  assert.deepEqual(
    results,
    refused.map(() => false),
  );
});

test('serves nothing until Access is set up', async () => {
  const assets = {
    fetch: () => assert.fail('the map must not be read'),
  };
  const response = await worker.fetch(request() as never, {
    ASSETS: assets as never,
  });
  assert.equal(response.status, 503);
});
