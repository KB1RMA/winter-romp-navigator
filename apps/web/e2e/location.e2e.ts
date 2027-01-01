import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import { pointAlong } from '../../mobile/src/model/trailMatch.ts';
import { ADMIN, answerAs } from './api.ts';
import {
  alongAt,
  drive,
  fail,
  listening,
  lose,
  middleOf,
  move,
  oneWay,
  pretendLocation,
  puck,
  QUICK_TO_DRAW,
  shiftClock,
  STEPS,
  watchSent,
} from './location.ts';

const LIVE = '#C2410C';
const GRAY = '#868E96';

const open = async (page: Page) => {
  await page.setViewportSize(QUICK_TO_DRAW);
  await pretendLocation(page);
  await answerAs(page, ADMIN);
  await page.goto('/');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
};

const button = (page: Page) =>
  page.getByRole('button', { name: 'Show my location' });

const locate = async (page: Page) => {
  await button(page).click();
  await expect(page.getByText('Finding your position')).toBeVisible();
};

/** How far the truck is from the middle of the map, in pixels. */
const offCenter = async (page: Page) => {
  const frame = await page.locator('.maplibregl-canvas').boundingBox();
  if (!frame) throw new Error('The map is not drawn');
  const { x, y } = await middleOf(puck(page));

  return Math.hypot(
    x - (frame.x + frame.width / 2),
    y - (frame.y + frame.height / 2),
  );
};

test('the map shows this device only while asked to, and sends nothing', async ({
  page,
}) => {
  await open(page);
  const sent = watchSent(page);
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
  expect((await listening(page)).watching).toBe(0);

  await locate(page);
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
  expect((await listening(page)).watching).toBe(1);
  await drive(page, true);
  await expect(puck(page)).toHaveAttribute('fill', LIVE);
  await expect(page.getByText('Finding your position')).toBeHidden();
  await expect.poll(() => offCenter(page)).toBeLessThan(40);

  await button(page).click();
  await expect(puck(page)).toHaveCount(0);
  expect((await listening(page)).watching).toBe(0);
  expect(sent).toEqual([]);
});

test('once found, the map stays where it is put and trails still open', async ({
  page,
}) => {
  await open(page);
  await locate(page);
  await drive(page, true);
  await expect.poll(() => offCenter(page)).toBeLessThan(40);

  const { width, height } = QUICK_TO_DRAW;
  await page.mouse.move(width * 0.6, height * 0.3);
  await page.mouse.down();
  await page.mouse.move(width * 0.4, height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => offCenter(page)).toBeGreaterThan(80);
  await drive(page, true, 2);
  // Longer than it takes to go there.
  await page.waitForTimeout(1_000);
  expect(await offCenter(page)).toBeGreaterThan(80);

  // The truck is on a trail, and does not cover it for a finger.
  const { x, y } = await middleOf(puck(page));
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(/\/trails\//);
  await expect(puck(page)).toBeVisible();
});

test('the map never shows an old position as current', async ({ page }) => {
  await open(page);
  await locate(page);
  await drive(page, true);
  await expect(puck(page)).toHaveAttribute('fill', LIVE);
  // Neither a date in the future nor a clock set back keeps it current.
  await move(page, [
    { spot: pointAlong(oneWay, alongAt(true, STEPS)), age: -60_000 },
  ]);
  await lose(page);
  await shiftClock(page, -60_000);
  await expect(page.getByText('GPS lost')).toBeVisible();
  await expect(page.getByText(/^Last position \d+ sec ago$/)).toBeVisible();
  await expect(puck(page)).toHaveAttribute('fill', GRAY);
  expect((await listening(page)).asked).toBeGreaterThan(0);
  await expectAccessible(page);
});

test('a refused location says how to allow it on the map', async ({ page }) => {
  await open(page);
  await locate(page);
  await fail(page, 1);
  await expect(page.getByText('No location')).toBeVisible();
  await expect(page.getByText(/^Allow location for this site/)).toBeVisible();
  await expect(page.locator('.maplibregl-marker')).toHaveCount(0);
});

test('far from the trails the map stays on them', async ({ page }) => {
  await open(page);
  await locate(page);
  const [lon, lat] = pointAlong(oneWay, 0);
  await move(page, [{ spot: [lon + 1, lat] }]);
  await expect(page.getByText('Not at the event')).toBeVisible();
  // The map did not go there.
  await expect(page.locator('.maplibregl-marker svg')).not.toBeInViewport();

  // It still goes there once this device arrives.
  await drive(page, true);
  await expect(page.getByText('Not at the event')).toBeHidden();
  await expect.poll(() => offCenter(page)).toBeLessThan(40);
});

test('one view at a time uses the position', async ({ page }) => {
  await open(page);
  await locate(page);
  await drive(page, true);
  await expect(puck(page)).toHaveCount(1);
  await page.getByRole('link', { name: 'Driving view' }).click();
  await expect(page.getByText('Finding your position')).toBeVisible();
  await drive(page, true, 2);
  await expect(page.getByText("You're on")).toBeVisible();
  await expect(puck(page)).toHaveCount(1);
  expect((await listening(page)).watching).toBe(1);

  await page.getByRole('button', { name: 'Close the driving view' }).click();
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await listening(page)).watching).toBe(1);
  await button(page).click();
  await expect.poll(async () => (await listening(page)).watching).toBe(0);
});
