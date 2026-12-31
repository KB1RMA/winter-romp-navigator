import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { type Provider, PROVIDER_NAMES } from '@romp/shared';

export const API = 'http://localhost:8788';
export const MAP = 'http://localhost:8789';

/** The code in the latest email to someone. */
export const codeSentTo = async (request: APIRequestContext, to: string) => {
  const response = await request.get(`${API}/e2e/emails`, { params: { to } });
  const emails = (await response.json()) as { text: string }[];

  return /\d{6}/.exec(emails.at(-1)?.text ?? '')?.[0] ?? '';
};

export const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

export const signInWithCode = async (
  page: Page,
  request: APIRequestContext,
  email: string,
) => {
  await page.goto(`${API}/account`);
  await page.getByLabel('Email address').fill(email);
  await press(page, 'Email me a code');
  await page.getByLabel('Code').fill(await codeSentTo(request, email));
  await press(page, 'Sign in');
};

export const signInWith = async (
  page: Page,
  site: string,
  provider: string,
  person: string,
) => {
  await page.goto(`${site}/account`);
  await page.getByRole('link', { name: `Continue with ${provider}` }).click();
  await expect(
    page.getByRole('heading', { name: `Pretend ${provider}` }),
  ).toBeVisible();
  await press(page, person);
};

const appHeaders = { 'expo-origin': 'romp://' };

/** What the app does first: it asks the API where to go, and opens that in a browser. */
export const openInApp = async (
  page: Page,
  request: APIRequestContext,
  provider: Provider,
  token?: string,
) => {
  const started = await request.post(
    `${API}/v1/auth/${token ? 'link-social' : 'sign-in/social'}`,
    {
      headers: {
        ...appHeaders,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      data: { provider, callbackURL: 'romp://signed-in' },
    },
  );
  expect(started.status()).toBe(200);
  const { url } = (await started.json()) as { url: string };
  await page.goto(
    `${API}/v1/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: url }).toString()}`,
  );
};

/** The whole of it: the app then waits to be sent back to romp://signed-in with the session. */
export const appSignIn = async (
  page: Page,
  request: APIRequestContext,
  provider: Provider,
  person: string,
  token?: string,
) => {
  await openInApp(page, request, provider, token);

  // Connecting names the account first, because anyone could have sent the link.
  if (token) {
    const name = `Connect ${PROVIDER_NAMES[provider]}`;
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await press(page, name);
    await expect(
      page.getByRole('heading', {
        name: `Pretend ${PROVIDER_NAMES[provider]}`,
      }),
    ).toBeVisible();
  }

  const back = page.waitForResponse((response) =>
    (response.headers().location ?? '').startsWith('romp://'),
  );
  await press(page, person);
  const returned = new URL((await back).headers().location ?? '');
  const cookie = returned.searchParams.get('cookie') ?? '';

  return {
    returned: `${returned.protocol}//${returned.host}`,
    token: /better-auth\.session_token=([^;]+)/.exec(cookie)?.[1] ?? '',
  };
};

export const accountFor = async (request: APIRequestContext, token: string) => {
  const response = await request.get(`${API}/v1/account`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  return {
    status: response.status(),
    body: (await response.json()) as {
      email: string | null;
      connections: { id: string; provider: string }[];
    },
  };
};
