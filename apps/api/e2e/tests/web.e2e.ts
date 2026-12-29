import { expect, test } from '@playwright/test';
import {
  API,
  codeSentTo,
  press,
  signInWith,
  signInWithCode,
} from './helpers.ts';

test('signs in with an emailed code, and out again', async ({
  page,
  request,
}) => {
  await signInWithCode(page, request, 'casey@example.com');
  await expect(page.getByText('Email: casey@example.com')).toBeVisible();

  const [cookie] = await page.context().cookies(API);
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Lax');

  await press(page, 'Sign out');
  await expect(page.getByLabel('Email address')).toBeVisible();
});

test('refuses a wrong code, and one that was used', async ({
  page,
  request,
}) => {
  const email = 'jo@example.com';
  await page.goto(`${API}/account`);
  await page.getByLabel('Email address').fill(email);
  await press(page, 'Email me a code');
  const code = await codeSentTo(request, email);
  await page.getByLabel('Code').fill(code === '000000' ? '111111' : '000000');
  await press(page, 'Sign in');
  await expect(page.getByRole('alert')).toContainText('wrong or too old');

  await page.getByLabel('Code').fill(code);
  await press(page, 'Sign in');
  await expect(page.getByText(`Email: ${email}`)).toBeVisible();

  const again = await request.post(`${API}/v1/auth/sign-in/email-otp`, {
    data: { email, otp: code },
  });
  expect(again.status()).toBe(400);
});

[
  { provider: 'Google', person: 'Pat', shows: 'Email: pat@gmail.com' },
  { provider: 'Facebook', person: 'Pat', shows: 'No email address' },
  {
    provider: 'Apple',
    person: 'Pat, hiding their address',
    shows: 'Email: abc123@privaterelay.appleid.com',
  },
].forEach(({ provider, person, shows }) => {
  test(`signs in with ${provider}`, async ({ page }) => {
    await signInWith(page, API, provider, person);
    await expect(page.getByText(shows)).toBeVisible();
    await expect(page.getByText(`Connected to ${provider}`)).toBeVisible();
  });

  test(`says so when someone cancels at ${provider}`, async ({ page }) => {
    await signInWith(page, API, provider, 'Cancel');
    await expect(page.getByText('You canceled signing in.')).toBeVisible();
    expect(await page.context().cookies(API)).not.toContainEqual(
      expect.objectContaining({ name: 'better-auth.session_token' }),
    );
  });
});

test('does not take the word of a provider for an address it does not run', async ({
  page,
}) => {
  await signInWith(
    page,
    API,
    'Google',
    'Sam, with an address Google does not vouch for',
  );
  await expect(page.getByText('No email address')).toBeVisible();
});

test('deletes an account for good', async ({ page, request }) => {
  await signInWithCode(page, request, 'robin@example.com');
  const cookies = await page.context().cookies(API);
  // Nothing happens until they say they mean it.
  await press(page, 'Delete my account');
  await expect(page.getByText('Email: robin@example.com')).toBeVisible();
  await page.getByLabel('I want to delete my account for good').check();
  await press(page, 'Delete my account');
  await expect(page.getByText('Your account is deleted')).toBeVisible();

  await page.context().addCookies(cookies);
  await page.goto(`${API}/account`);
  await expect(page.getByLabel('Email address')).toBeVisible();
});

test('another website cannot sign a visitor in to its own account', async ({
  page,
  request,
}) => {
  const email = 'taken@example.com';
  await request.post(`${API}/v1/auth/email-otp/send-verification-otp`, {
    data: { email, type: 'sign-in' },
  });
  const otp = await codeSentTo(request, email);
  // A form that sends text which happens to be JSON: {"email":…,"otp":…,"x":"="}
  const name = `{"email":"${email}","otp":"${otp}","x":"`;
  await page.goto('http://127.0.0.1:8788/v1/health');
  await page.setContent(
    `<form method="post" enctype="text/plain" action="${API}/v1/auth/sign-in/email-otp"><input type="hidden" name='${name}' value='"}'><button>Go</button></form>`,
  );
  const [response] = await Promise.all([
    page.waitForResponse(/sign-in\/email-otp/),
    press(page, 'Go'),
  ]);
  expect(response.status()).toBe(400);
  await page.goto(`${API}/account`);
  await expect(page.getByLabel('Email address')).toBeVisible();
});
