import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import { ADMIN, answerAs, PLACE_ID } from './api.ts';

const press = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

/** The body of the next change the page sends. */
const nextSent = async (page: Page, method: string) =>
  (
    await page.waitForRequest((request) => request.method() === method)
  ).postDataJSON() as unknown;

test.beforeEach(({ page }) => answerAs(page, ADMIN));

test('a report needs a condition that someone chose', async ({ page }) => {
  await page.goto(`/places/${encodeURIComponent(PLACE_ID)}`);
  await press(page, 'Send');
  const condition = page.getByLabel('What it was like');
  await expect(condition).toHaveAccessibleDescription(
    'Choose what it was like',
  );
  await expect(condition).toBeFocused();
  await expectAccessible(page);

  await condition.selectOption('winch');
  await page.getByLabel('Note (optional)').fill('  Deep ruts  ');
  const sent = nextSent(page, 'PUT');
  await press(page, 'Send');
  expect(await sent).toMatchObject({ condition: 'winch', note: 'Deep ruts' });
});

test('a group code is checked, and sent as capitals', async ({ page }) => {
  await page.goto('/groups');
  await page.getByLabel('Group code').fill('abc10l');
  await press(page, 'Join');
  await expect(page.getByText(/never 0, O, 1/)).toBeVisible();
  await expect(page.getByText('Enter a name')).toBeVisible();

  await page.getByLabel('Group code').fill('abc234');
  await page.getByLabel(/^Your name/).fill('Lee');
  const joined = page.waitForRequest('**/groups/ABC234/members');
  await press(page, 'Join');
  expect((await joined).postDataJSON()).toEqual({
    name: 'Lee',
    watching: true,
  });
});

test('a role needs an email address', async ({ page }) => {
  await page.goto('/organizer/roles');
  const email = page.getByLabel('Their email address');
  await email.fill('lee');
  await press(page, 'Add');
  await expect(email).toHaveAccessibleDescription(/^Enter an email address/);

  await email.fill('Lee@Example.com');
  const sent = nextSent(page, 'POST');
  await press(page, 'Add');
  expect(await sent).toEqual({ email: 'lee@example.com', role: 'moderator' });
});

test('an announcement needs a title, then a second press', async ({ page }) => {
  await page.goto('/organizer/announce');
  await press(page, 'Send to everyone');
  await expect(page.getByText('Enter a title')).toBeVisible();

  await page.getByLabel('Title').fill('Lunch');
  await press(page, 'Send to everyone');
  // Changing it takes the question back.
  await page.getByLabel('Title').fill('Lunch now');
  await expect(page.getByRole('button', { name: /^Yes, send/ })).toBeHidden();
  await press(page, 'Send to everyone');
  const sent = nextSent(page, 'POST');
  await press(page, 'Yes, send “Lunch now” to everyone');
  expect(await sent).toEqual({ title: 'Lunch now', body: '' });
});
