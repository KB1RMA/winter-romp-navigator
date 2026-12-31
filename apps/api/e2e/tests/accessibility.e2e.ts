import { expect, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import {
  API,
  openInApp,
  press,
  signInWith,
  signInWithCode,
} from './helpers.ts';

// Each check waits for what the page should show, so that a wrong page does not pass.

test('signing in is accessible', async ({ page }) => {
  await page.goto(`${API}/account`);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Email address').fill('kim@example.com');
  await press(page, 'Email me a code');
  await expect(page.getByLabel('Code')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Code').fill('000000');
  await press(page, 'Sign in');
  await expect(page.getByRole('alert')).toBeVisible();
  await expectAccessible(page);

  await page.goto(`${API}/account/problem?error=access_denied`);
  await expect(page.getByText('You canceled signing in.')).toBeVisible();
  await expectAccessible(page);
});

test('asking for access is accessible', async ({ page, request }) => {
  await signInWithCode(page, request, 'lee@example.com');
  await expect(
    page.getByRole('heading', { name: 'Ask for access' }),
  ).toBeVisible();
  await page.getByLabel('Your name').fill('Lee Reed');
  await page.getByLabel('Name on the registration').fill('Lee Reed');
  await page.getByLabel('How would the organizers').fill('From Bangor');
  await page.getByLabel('At the Romp').selectOption('registered');
  await expect(page.getByLabel('Color')).toBeVisible();
  await expectAccessible(page);

  // The vehicle is missing, which only the server checks.
  await press(page, 'Send for approval');
  await expect(page.getByRole('alert')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('At the Romp').selectOption('passenger');
  await press(page, 'Send for approval');
  await expect(
    page.getByRole('heading', { name: 'Waiting for approval' }),
  ).toBeVisible();
  await page.getByText('Change it').click();
  await expect(page.getByLabel('Your name')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('I want to delete my account for good').check();
  await press(page, 'Delete my account');
  await expect(page.getByText('Your account is deleted')).toBeVisible();
  await expectAccessible(page);
});

test('being let in is accessible', async ({ page }) => {
  await signInWith(page, API, 'Google', 'Admin');
  await expect(page.getByRole('link', { name: /^Moderation/ })).toBeVisible();
  await expectAccessible(page);

  await page.goto(`${API}/get-map`);
  await expect(page.getByRole('link', { name: 'Open the app' })).toBeVisible();
  await expectAccessible(page);
});

test('connecting another way to sign in is accessible', async ({
  page,
  request,
}) => {
  await signInWithCode(page, request, 'max@example.com');
  await expect(page.getByText('Email: max@example.com')).toBeVisible();
  const cookies = await page.context().cookies(API);
  const session = cookies.find(
    ({ name }) => name === 'better-auth.session_token',
  );
  await openInApp(page, request, 'google', session?.value);
  await expect(
    page.getByRole('heading', { name: 'Connect Google' }),
  ).toBeVisible();
  await expectAccessible(page);
});
