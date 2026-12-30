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
  await page.goto(MAP);
  await expect(page).toHaveURL(`${MAP}/account`);
  await expect(
    page.getByRole('heading', { name: 'Ask for access' }),
  ).toBeVisible();
  const trails = await page.request.get(`${MAP}/api/v1/map`);
  expect(trails.status()).toBe(403);
  const picture = await page.request.get(
    `${MAP}/api/v1/map/close-up/clearing.webp`,
  );
  expect(picture.status()).toBe(403);
});

test('a newcomer asks for access without the app', async ({ page }) => {
  await signInWith(page, MAP, 'Facebook', 'Alex, without an address');
  await page.getByLabel('Your name').fill('Alex Reed');
  await page.getByLabel('Name on the registration').fill('Robin Reed');
  await page.getByLabel('How would the organizers').fill('From Bangor');
  await page.getByLabel('At the Romp').selectOption('registered');
  await expect(page.getByLabel('Color')).toBeVisible();
  await page.getByLabel('At the Romp').selectOption('passenger');
  await expect(page.getByLabel('Color')).toBeHidden();
  await press(page, 'Send for approval');
  await expect(
    page.getByRole('heading', { name: 'Waiting for approval' }),
  ).toBeVisible();
  await expect(page.getByText('Riding with Robin Reed')).toBeVisible();
});

test('takes an administrator on to the page they opened', async ({ page }) => {
  await page.goto(`${MAP}/admin/people`);
  await page.getByRole('link', { name: 'Continue with Google' }).click();
  await press(page, 'Admin');
  await expect(page).toHaveURL(`${MAP}/admin/people`);

  await page.goto(`${MAP}/account`);
  await expect(page.getByRole('link', { name: /^Moderation/ })).toBeVisible();
});

test('shows the map to someone it is for', async ({ page }) => {
  await signInWith(page, MAP, 'Google', 'Admin');
  await page.getByRole('link', { name: 'Open the map' }).click();
  await expect(
    page.getByRole('heading', { name: 'Stand-in map' }),
  ).toBeVisible();
  // The trails come from the API, as they do for the phone apps.
  const trails = await page.request.get(`${MAP}/api/v1/map`);
  expect(await trails.json()).toMatchObject({ format: 1 });

  await page.goto(`${MAP}/account`);
  await press(page, 'Sign out');
  await page.goto(MAP);
  await expect(page).toHaveURL(`${MAP}/account`);
});

test('does not pass on the rest of the API', async ({ request }) => {
  const response = await request.get(`${MAP}/v1/admin/registrations`);
  expect(response.status()).toBe(403);
});
