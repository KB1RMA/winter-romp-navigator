import { type Provider } from '@romp/shared';
import { expect, test } from '@playwright/test';
import { accountFor, API, appSignIn, codeSentTo } from './helpers.ts';

const people: [Provider, string][] = [
  ['google', 'Pat'],
  ['facebook', 'Alex, without an address'],
  ['apple', 'Pat, hiding their address'],
];

people.forEach(([provider, person]) => {
  test(`returns to the app from ${provider} with a session`, async ({
    page,
    request,
  }) => {
    const { returned, token } = await appSignIn(
      page,
      request,
      provider,
      person,
    );
    expect(returned).toBe('romp://signed-in');
    const { status, body } = await accountFor(request, token);
    expect(status).toBe(200);
    expect(body.connections.map((connection) => connection.provider)).toContain(
      provider,
    );

    const news = `${API}/v1/announcements`;
    const signedOut = await request.get(news);
    expect(signedOut.status()).toBe(403);
    expect(await signedOut.json()).toMatchObject({ reason: 'sign-in' });
    const signedIn = await request.get(news, {
      headers: { 'X-Session': token },
    });
    expect(signedIn.status()).toBe(403);
    expect(await signedIn.json()).toMatchObject({ reason: 'pending' });
  });
});

test('connects another way to sign in, and disconnects it', async ({
  page,
  request,
}) => {
  const email = 'lee@example.com';
  await request.post(`${API}/v1/auth/email-otp/send-verification-otp`, {
    data: { email, type: 'sign-in' },
  });
  const signedIn = await request.post(`${API}/v1/auth/sign-in/email-otp`, {
    data: { email, otp: await codeSentTo(request, email) },
  });
  const token = signedIn.headers()['set-auth-token'] ?? '';

  // Goes before web.e2e.ts, where this person gets an account of their own.
  await appSignIn(
    page,
    request,
    'google',
    'Sam, with an address Google does not vouch for',
    token,
  );
  const { body } = await accountFor(request, token);
  expect(body.email).toBe(email);
  const [connection] = body.connections;
  expect(connection?.provider).toBe('google');

  const disconnected = await request.post(`${API}/v1/auth/unlink-account`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { accountId: connection?.id },
  });
  expect(disconnected.status()).toBe(200);
  expect((await accountFor(request, token)).body.connections).toEqual([]);
});

test('lets app reviewers in with their fixed code, and nobody else', async ({
  request,
}) => {
  const attempt = async (email: string) => {
    await request.post(`${API}/v1/auth/email-otp/send-verification-otp`, {
      data: { email, type: 'sign-in' },
    });
    const response = await request.post(`${API}/v1/auth/sign-in/email-otp`, {
      data: { email, otp: '246810' },
    });

    return response.status();
  };

  expect(await attempt('someone@example.com')).toBe(400);
  expect(await attempt('review@example.com')).toBe(200);
});
