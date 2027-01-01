import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import type { Network } from '../../mobile/src/model/network.ts';
import {
  bearingBetween,
  pointAlong,
} from '../../mobile/src/model/trailMatch.ts';
import { ADMIN, answerAs, pack } from './api.ts';

type Pretend = {
  move: (coords: object, age?: number) => void;
  fail: (code: number) => void;
};

/** In place of the browser's own, which cannot be given a heading or refuse. */
const pretendLocation = (page: Page) =>
  page.addInitScript(() => {
    const heard: PositionCallback[] = [];
    const failed: PositionErrorCallback[] = [];
    Object.assign(window, {
      pretend: {
        move: (coords: object, age = 0) => {
          heard.forEach((hear) => {
            hear({
              coords,
              timestamp: Date.now() - age,
            } as GeolocationPosition);
          });
        },
        fail: (code: number) => {
          failed.forEach((fail) => {
            fail({ code } as GeolocationPositionError);
          });
        },
      },
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition: (hear: PositionCallback, fail: PositionErrorCallback) =>
          heard.push(hear) + failed.push(fail),
        // Stays quiet, so that a position can get old.
        getCurrentPosition: () => undefined,
        clearWatch: () => {
          heard.length = 0;
          failed.length = 0;
        },
      },
    });
  });

type Report = { spot: readonly number[]; heading?: number; age?: number };

/** In one go: each trip to the page waits for the map to draw, which is slow without a graphics card. */
const move = (page: Page, reports: Report[]) =>
  page.evaluate(
    (all) => {
      const { pretend } = window as unknown as { pretend: Pretend };
      all.forEach(({ coords, age }) => {
        pretend.move(coords, age);
      });
    },
    reports.map(({ spot: [longitude, latitude], heading = null, age = 0 }) => ({
      coords: {
        longitude,
        latitude,
        accuracy: 4,
        heading,
        speed: heading === null ? null : 4,
      },
      age,
    })),
  );

const fail = (page: Page, code: number) =>
  page.evaluate((given) => {
    (window as unknown as { pretend: Pretend }).pretend.fail(given);
  }, code);

const { trails } = pack.network as unknown as Network;
const [oneWay] = trails
  .filter((trail) => trail.oneWay !== null)
  .sort((a, b) => b.length - a.length);

/** Meters apart, and how many positions: far enough to be sure of the trail and the way. */
const STEP_M = 5;
const STEPS = 30;

/** Drives along the middle of the longest one-way trail, the right way or against it. */
const drive = async (page: Page, allowed: boolean) => {
  const sign = (oneWay?.oneWay === 'forward') === allowed ? 1 : -1;
  const spotAt = (step: number) =>
    pointAlong(oneWay, (oneWay?.length ?? 0) / 2 + sign * step * STEP_M);

  await move(
    page,
    Array.from({ length: STEPS }, (_, step) => ({
      spot: spotAt(step),
      heading: bearingBetween(spotAt(step), spotAt(step + 1)),
      // A second apart, ending now.
      age: (STEPS - 1 - step) * 1_000,
    })),
  );
};

/** `cards` alone never gets the map's pictures, so nothing is drawn: following in 3D is slow without a graphics card. */
const open = async (page: Page, shown: 'map' | 'cards' = 'map') => {
  await pretendLocation(page);
  await answerAs(page, ADMIN);
  if (shown === 'cards') await page.route('**/*.jpg', () => undefined);
  await page.goto('/');
  await page.getByRole('link', { name: 'Driving view' }).click();
  await expect(page.getByText('Finding your position')).toBeVisible();
  // The map, so that there is something to follow on.
  if (shown === 'map')
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
};

const puck = (page: Page) => page.locator('.maplibregl-marker path');

test('the driving view follows this device and names its trail', async ({
  page,
}) => {
  const sent: string[] = [];
  await open(page);
  page.on('request', (request) => {
    if (request.method() !== 'GET') sent.push(request.url());
  });
  await drive(page, true);
  await expect(page.getByText("You're on")).toBeVisible();
  await expect(page.getByText('One-way, your way')).toBeVisible();
  await expect(puck(page)).toBeVisible();

  // Dragging looks around, and the map stays there until asked to go back.
  const back = page.getByRole('button', { name: 'Back to my truck' });
  await expect(back).toBeHidden();
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.mouse.move(width * 0.7, height * 0.3);
  await page.mouse.down();
  await page.mouse.move(width * 0.6, height * 0.5, { steps: 5 });
  await page.mouse.up();
  await back.click();
  await expect(back).toBeHidden();

  await page.getByRole('button', { name: 'Close the driving view' }).click();
  await expect(page.getByRole('link', { name: 'News' })).toBeVisible();
  await expect(puck(page)).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('the cards on a trail are accessible', async ({ page }) => {
  await open(page, 'cards');
  await drive(page, true);
  await expect(page.getByText('One-way, your way')).toBeVisible();
  await expectAccessible(page);
});

test('driving against a one-way trail warns', async ({ page }) => {
  await open(page, 'cards');
  await drive(page, false);
  await expect(page.getByRole('alert')).toContainText('WRONG WAY');
  await expectAccessible(page);
});

test('an old position is never shown as current', async ({ page }) => {
  await open(page);
  await drive(page, true);
  await expect(puck(page)).toHaveAttribute('fill', '#C2410C');
  await expect(page.getByText('GPS lost')).toBeVisible();
  await expect(page.getByText(/^Last position \d+ sec ago$/)).toBeVisible();
  await expect(puck(page)).toHaveAttribute('fill', '#868E96');
});

test('a refused location says how to allow it', async ({ page }) => {
  await open(page, 'cards');
  await fail(page, 1);
  await expect(page.getByText('No location')).toBeVisible();
  await expect(page.getByText(/^Allow location for this site/)).toBeVisible();
  await expectAccessible(page);
});

test('far from the event the map stays on the trails', async ({ page }) => {
  await open(page);
  const [lon, lat] = pointAlong(oneWay, 0);
  await move(page, [{ spot: [lon + 1, lat] }]);
  await expect(page.getByText('Not at the event')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Back to my truck' }),
  ).toBeHidden();
});
