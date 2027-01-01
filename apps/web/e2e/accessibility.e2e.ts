import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import { ADMIN, answerAs, JOINED, pack, PLACE_ID } from './api.ts';

type View = {
  name: string;
  path: string;
  /** Something only this view says, so that a wrong or half-loaded one does not pass. */
  shows: string | RegExp;
  account?: typeof ADMIN | null;
  /** What someone does there first. */
  act?: (page: Page) => Promise<void>;
};

const trail = pack.trails.features[0]?.properties;

const press = (name: string) => (page: Page) =>
  page.getByRole('button', { name, exact: true }).first().click();

const VIEWS: View[] = [
  { name: 'the map', path: '/', shows: 'News' },
  {
    name: 'the menu',
    path: '/',
    shows: 'Privacy policy',
    act: (page) => page.getByRole('button', { name: /^Menu/ }).click(),
  },
  { name: 'map layers', path: '/layers', shows: 'Contours' },
  // The test browser refuses to give its location.
  { name: 'the driving view', path: '/drive', shows: 'No location' },
  { name: 'trails', path: '/trails', shows: 'Points of interest' },
  {
    name: 'one trail',
    path: `/trails/${trail?.id ?? ''}`,
    shows: 'What people reported',
  },
  {
    name: 'a place',
    path: `/places/${encodeURIComponent(PLACE_ID)}`,
    shows: 'Report what you saw',
    act: press('Block author'),
  },
  { name: 'trail conditions', path: '/reports', shows: /To report a place/ },
  { name: 'news', path: '/news', shows: 'Lunch at noon' },
  { name: 'groups', path: '/groups', shows: 'Published groups' },
  {
    name: 'a joined group',
    path: '/groups',
    shows: 'Watching in a browser',
    act: async (page) => {
      await page.evaluate((joined) => {
        localStorage.setItem('romp.group', joined);
      }, JSON.stringify(JOINED));
      await page.reload();
    },
  },
  { name: 'the account', path: '/me', shows: 'admin@example.com' },
  {
    name: 'the account, signed out',
    path: '/me',
    shows: 'Sign in',
    account: null,
  },
  {
    name: 'news, signed out',
    path: '/news',
    shows: 'Sign in to use this.',
    account: null,
  },
  {
    name: 'an address that leads nowhere',
    path: '/nothing',
    shows: 'There is nothing at this address.',
  },
  { name: 'organizer tools', path: '/organizer', shows: 'Organizers' },
  {
    name: 'requests to join',
    path: '/organizer/requests',
    shows: 'Answered',
    act: (page) => page.getByText('have not asked to join').click(),
  },
  { name: 'people', path: '/organizer/people', shows: 'lee@example.com' },
  {
    name: 'registrations',
    path: '/organizer/registrations',
    shows: /1995 Discovery/,
  },
  { name: 'roles', path: '/organizer/roles', shows: 'lee@example.com' },
  {
    name: 'flagged reports and groups',
    path: '/organizer/flagged',
    shows: 'Hidden from people outside it',
  },
  {
    name: 'announcements',
    path: '/organizer/announce',
    shows: 'Send an announcement',
    act: press('Edit'),
  },
  {
    name: 'trucks',
    path: '/organizer/trucks',
    shows: 'Trucks on the trails: 3',
  },
];

VIEWS.forEach(({ name, path, shows, account = ADMIN, act }) => {
  test(`${name}: accessible`, async ({ page }) => {
    await answerAs(page, account);
    await page.goto(path);
    await act?.(page);
    await expect(
      page.getByText(shows).filter({ visible: true }).first(),
    ).toBeVisible();
    await expectAccessible(page);
  });
});

test('the menu closes when someone follows a link', async ({ page }) => {
  await answerAs(page, ADMIN);
  await page.goto('/');
  await page.getByRole('button', { name: /^Menu/ }).click();
  const menu = page.getByRole('navigation', { name: 'Menu' });
  await menu.getByRole('link', { name: 'Trail conditions' }).click();
  await expect(page).toHaveURL('/reports');
  await expect(menu).toBeHidden();
});

test('a truck whose position is rough looks different on the map', async ({
  page,
}) => {
  await answerAs(page, ADMIN);
  await page.goto('/groups');
  await page.evaluate((joined) => {
    localStorage.setItem('romp.group', joined);
  }, JSON.stringify(JOINED));
  await page.reload();
  const mark = (name: string) =>
    page.locator('.maplibregl-marker', { hasText: name });
  await expect(mark('Sam')).toContainText('±150 m');
  await expect(mark('Sam')).toHaveCSS('border-style', 'dashed');
  await expect(mark('Max')).toHaveCSS('border-style', 'solid');
});

test('a group whose center is approximate says so on the map', async ({
  page,
}) => {
  await answerAs(page, ADMIN);
  await page.goto('/groups');
  const mark = (name: string) =>
    page.locator('.maplibregl-marker', { hasText: name });
  await expect(mark('Beginners')).toContainText('approximate');
  await expect(mark('Beginners')).toHaveCSS('border-style', 'dashed');
  await expect(mark('Series trucks')).not.toContainText('approximate');
});

test('turning off other groups takes them off the map', async ({ page }) => {
  await answerAs(page, ADMIN);
  await page.goto('/groups');
  const pins = page.locator('.maplibregl-marker');
  await expect(pins).toHaveCount(3);

  await page.goto('/layers');
  await page.getByRole('button', { name: 'Other groups' }).click();
  await page.goto('/groups');
  await expect(
    page.getByText('Other groups are hidden on the map.'),
  ).toBeVisible();
  await expect(pins).toHaveCount(0);

  // A joined group's members show anyway, and the switch has nothing to offer.
  await page.evaluate((joined) => {
    localStorage.setItem('romp.group', joined);
  }, JSON.stringify(JOINED));
  await page.reload();
  await expect(page.getByText('Watching in a browser')).toBeVisible();
  await expect(pins).not.toHaveCount(0);
  await expect(
    page.getByText('Other groups are hidden on the map.'),
  ).toBeHidden();
});
