import { expect, test } from '@playwright/test';
import { MAP, press, signInWith } from './helpers.ts';

test('sends a stranger to sign in, and shows them no map', async ({
  page,
  request,
}) => {
  await page.goto(`${MAP}/trails`);
  await expect(page).toHaveURL(`${MAP}/account`);
  const file = await request.get(`${MAP}/index.html`);
  expect(file.status()).toBe(403);
  expect(await file.text()).not.toContain('Stand-in map');
});

test('an account is not enough to see the map', async ({ page }) => {
  await signInWith(page, MAP, 'Google', 'Pat');
  await expect(page.getByText('Email: pat@gmail.com')).toBeVisible();
  await expect(page.getByText(/waiting for the organizers/)).toBeVisible();
  const response = await page.goto(MAP);
  expect(response?.status()).toBe(403);
});

test('shows the map to someone it is for', async ({ page }) => {
  await signInWith(page, MAP, 'Google', 'Admin');
  await page.getByRole('link', { name: 'Open the map' }).click();
  await expect(
    page.getByRole('heading', { name: 'Stand-in map' }),
  ).toBeVisible();

  await page.goto(`${MAP}/account`);
  await press(page, 'Sign out');
  await page.goto(MAP);
  await expect(page).toHaveURL(`${MAP}/account`);
});

test('does not pass on the rest of the API', async ({ request }) => {
  const response = await request.get(`${MAP}/v1/admin/registrations`);
  expect(response.status()).toBe(403);
});
