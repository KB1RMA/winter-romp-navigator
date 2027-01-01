import { expect, type Locator, type Page, test } from '@playwright/test';
import { expectAccessible } from '@romp/ui/accessibility';
import type { Network } from '../../mobile/src/model/network.ts';
import {
  bearingBetween,
  pointAlong,
} from '../../mobile/src/model/trailMatch.ts';
import { TRUCK_Y } from '../../mobile/src/model/driveView.ts';
import { ADMIN, answerAs, pack } from './api.ts';

type Pretend = {
  move: (coords: object, age?: number) => void;
  fail: (code: number) => void;
  /** Moves the device's own clock, as when a phone corrects it. */
  shiftClock: (ms: number) => void;
  /** How many are listening, and how often the position was asked for again. */
  state: () => { watching: number; asked: number };
};

/** In place of the browser's own, which cannot be given a heading or refuse. */
const pretendLocation = (page: Page) =>
  page.addInitScript(() => {
    const heard: PositionCallback[] = [];
    const failed: PositionErrorCallback[] = [];
    const counts = { asked: 0, shift: 0 };
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + counts.shift;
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
        shiftClock: (ms: number) => {
          counts.shift += ms;
        },
        state: () => ({ watching: heard.length, asked: counts.asked }),
      },
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition: (hear: PositionCallback, fail: PositionErrorCallback) =>
          heard.push(hear) + failed.push(fail),
        // Stays quiet, so that a position can get old.
        getCurrentPosition: () => {
          counts.asked += 1;
        },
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

const shiftClock = (page: Page, ms: number) =>
  page.evaluate((by) => {
    (window as unknown as { pretend: Pretend }).pretend.shiftClock(by);
  }, ms);

const listening = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { pretend: Pretend }).pretend.state(),
  );

const { trails } = pack.network as unknown as Network;
const [oneWay] = trails
  .filter((trail) => trail.oneWay !== null)
  .sort((a, b) => b.length - a.length);

/** Meters apart, and how many positions: far enough to be sure of the trail and the way. */
const STEP_M = 5;
const STEPS = 30;

const signOf = (allowed: boolean) =>
  (oneWay?.oneWay === 'forward') === allowed ? 1 : -1;
const alongAt = (allowed: boolean, step: number) =>
  (oneWay?.length ?? 0) / 2 + signOf(allowed) * step * STEP_M;

/** Drives along the middle of the longest one-way trail, the right way or against it. */
const drive = async (page: Page, allowed: boolean, from = 0) => {
  const spotAt = (step: number) =>
    pointAlong(oneWay, alongAt(allowed, from + step));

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
const open = async (
  page: Page,
  shown: 'map' | 'cards' = 'map',
  map: object = pack,
) => {
  await pretendLocation(page);
  await answerAs(page, ADMIN);
  await page.route('**/api/v1/map', (route) => route.fulfill({ json: map }));
  if (shown === 'cards') await page.route('**/*.jpg', () => undefined);
  await page.goto('/');
  await page.getByRole('link', { name: 'Driving view' }).click();
  await expect(page.getByText('Finding your position')).toBeVisible();
  // The map, so that there is something to follow on.
  if (shown === 'map')
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
};

const WAYS_OUT = 5;
const NO_ENTRY = 'Old Quarry Road Extension North';

/** The same map, with a junction just ahead that has as many ways out as any on the real one, and long names. */
const crowded = (allowed: boolean) => {
  if (!oneWay) throw new Error('The map has no one-way trail');
  const at = alongAt(allowed, STEPS + 8);
  const forward = signOf(allowed) > 0;
  const bearing = bearingBetween(
    pointAlong(oneWay, at - signOf(allowed) * 10),
    pointAlong(oneWay, at),
  );
  const others = Array.from({ length: WAYS_OUT - 1 }, (_, index) => ({
    ...oneWay,
    id: `made-up-${String(index)}`,
    name:
      index === 0 ? NO_ENTRY : `Upper Meadow Connector Trail ${String(index)}`,
    oneWay: index === 0 ? oneWay.oneWay : null,
    direction: index === 0 ? oneWay.direction : 'unmarked',
    // Away from the truck, so it is never taken to be on one.
    line: oneWay.line.map(([lon, lat]) => [lon + 0.01, lat]),
  }));

  return {
    ...pack,
    network: {
      ...pack.network,
      trails: [...trails, ...others],
      junctions: [
        {
          id: 'crowded',
          coordinates: pointAlong(oneWay, at),
          visits: [{ trailId: oneWay.id, at }],
          exits: [
            {
              bearing: (bearing + 180) % 360,
              trails: [{ trailId: oneWay.id, forward: !forward, at }],
            },
            { bearing, trails: [{ trailId: oneWay.id, forward, at }] },
            ...others.map(({ id }, index) => ({
              bearing: (bearing + 50 + index * 25) % 360,
              // Into the first one against its direction.
              trails: [
                {
                  trailId: id,
                  forward: index === 0 && oneWay.oneWay !== 'forward',
                  at: 0,
                },
              ],
            })),
          ],
        },
      ],
    },
  };
};

/** Fewer pixels, for the tests that follow on the map. */
const QUICK_TO_DRAW = { width: 800, height: 450 };
const SMALL_PHONE = { width: 360, height: 560 };
const SHORTEST = { ...SMALL_PHONE, height: 440 };

const openCrowded = async (
  page: Page,
  allowed: boolean,
  shown: 'map' | 'cards',
) => {
  await page.setViewportSize(SMALL_PHONE);
  await open(page, shown, crowded(allowed));
  await drive(page, allowed);
};

/** On screen, with nothing drawn over any end of it. */
const expectUncovered = async (words: Locator) => {
  await expect(words).toBeInViewport({ ratio: 1 });
  expect(
    await words.evaluate((element) =>
      // Each line of it: between two there is nothing to find.
      [...element.getClientRects()].every(({ left, right, top, bottom }) =>
        [left + 2, (left + right) / 2, right - 2].every((x) => {
          const seen = document.elementFromPoint(x, (top + bottom) / 2);

          return seen !== null && element.contains(seen);
        }),
      ),
    ),
  ).toBe(true);
};

const middleOf = async (shape: Locator) => {
  const box = await shape.boundingBox();
  if (!box) throw new Error('Not drawn');

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Following keeps the truck at one place on the screen while the land moves under it. */
const expectFollowed = async (page: Page) => {
  await expect(async () => {
    const frame = await page.locator('.maplibregl-canvas').boundingBox();
    if (!frame) throw new Error('The map is not drawn');
    const { x, y } = await middleOf(puck(page));
    expect(Math.abs(x - (frame.x + frame.width / 2))).toBeLessThan(30);
    expect(
      Math.abs(y - (frame.y + frame.height * TRUCK_Y.heading)),
    ).toBeLessThan(30);
  }).toPass();
};

const puck = (page: Page) => page.locator('.maplibregl-marker path');

test('the driving view follows this device and names its trail', async ({
  page,
}) => {
  await page.setViewportSize(QUICK_TO_DRAW);
  await open(page);
  await drive(page, true);
  await expect(page.getByText("You're on")).toBeVisible();
  await expect(page.getByText('One-way, your way')).toBeVisible();
  await expectFollowed(page);
  await drive(page, true, 10);
  await expectFollowed(page);

  await page.getByRole('button', { name: 'Close the driving view' }).click();
  await expect(page.getByRole('link', { name: 'News' })).toBeVisible();
  await expect(puck(page)).toHaveCount(0);
});

test('looking around and zooming last until asked to go back', async ({
  page,
}) => {
  await page.setViewportSize(QUICK_TO_DRAW);
  await open(page);
  await drive(page, true);
  await expectFollowed(page);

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
  await expectFollowed(page);

  // A mouse wheel zooms, and the next position does not undo it.
  await page.mouse.wheel(0, 400);
  await expect(back).toBeVisible();
  await drive(page, true, 12);
  await expect(back).toBeVisible();
});

test('the position stays on this device, and stops with the view', async ({
  page,
}) => {
  const sent: string[] = [];
  await open(page, 'cards');
  const places = Array.from({ length: STEPS }, (_, step) =>
    pointAlong(oneWay, alongAt(true, step)),
  ).flatMap((spot) => spot.map((value) => value.toFixed(4)));
  page.on('request', (request) => {
    const said = `${request.url()} ${request.postData() ?? ''}`;
    if (
      request.method() !== 'GET' ||
      places.some((place) => said.includes(place))
    )
      sent.push(said);
  });
  await drive(page, true);
  await expect(page.getByText("You're on")).toBeVisible();
  expect((await listening(page)).watching).toBe(1);

  await page.getByRole('button', { name: 'Close the driving view' }).click();
  await expect(page.getByRole('link', { name: 'News' })).toBeVisible();
  expect((await listening(page)).watching).toBe(0);
  const { asked } = await listening(page);
  // Longer than it waits before asking again.
  await page.waitForTimeout(6_000);
  expect((await listening(page)).asked).toBe(asked);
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
  // It asked again before giving up.
  expect((await listening(page)).asked).toBeGreaterThan(0);
});

test('a position dated in the future hides no later one, and gets old', async ({
  page,
}) => {
  await open(page, 'cards');
  await move(page, [
    { spot: pointAlong(oneWay, alongAt(false, 0)), age: -60_000 },
  ]);

  // One at a time, as they happen: each is newer than the one before. Without a speed, which
  // would say that a truck cannot have come this far in so short a time.
  for (const step of Array.from({ length: STEPS }, (_, index) => index + 1))
    await move(page, [{ spot: pointAlong(oneWay, alongAt(false, step)) }]);

  await expect(page.getByRole('alert')).toContainText('WRONG WAY');
  await move(page, [
    { spot: pointAlong(oneWay, alongAt(false, STEPS + 1)), age: -60_000 },
  ]);
  await expect(page.getByText('GPS lost')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

test('a clock set back while driving makes no old position current', async ({
  page,
}) => {
  await open(page, 'cards');
  await drive(page, true);
  await expect(page.getByText("You're on")).toBeVisible();
  await shiftClock(page, -60_000);
  await expect(page.getByText('GPS lost')).toBeVisible();
  // And later ones still count.
  await drive(page, false);
  await expect(page.getByRole('alert')).toContainText('WRONG WAY');
});

test('warnings stay in sight on a small phone at a large junction', async ({
  page,
}) => {
  await openCrowded(page, false, 'cards');
  // Some phones' letters are wider than this computer's, so more of the names take two lines.
  await page.addStyleTag({
    content: 'body { font-family: Verdana, "DejaVu Sans", sans-serif; }',
  });
  await expectUncovered(page.getByText('WRONG WAY'));
  await expect(page.getByRole('listitem')).toHaveCount(WAYS_OUT);
  const blocked = page.getByRole('listitem').filter({ hasText: NO_ENTRY });
  await expectUncovered(blocked.getByText(NO_ENTRY));
  await expectUncovered(blocked.getByText(/do not enter/i));
  await Promise.all(
    (await page.getByRole('listitem').all()).map((way) =>
      expectUncovered(way.locator('b')),
    ),
  );
  // A split screen cannot fit every long name, but what not to do stays.
  await page.setViewportSize(SHORTEST);
  await expectUncovered(page.getByText('WRONG WAY'));
  await expectUncovered(blocked.getByText(NO_ENTRY));
  await expectUncovered(blocked.getByText(/do not enter/i));
  await expectAccessible(page);
});

test('the truck and all the trails stay in sight on a small phone', async ({
  page,
}) => {
  await openCrowded(page, true, 'map');
  await expectFollowed(page);
  await expect(puck(page)).toBeInViewport();

  const inTheClear = async () => {
    const { x, y } = await middleOf(puck(page));
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(SMALL_PHONE.width);
    const boxes = await Promise.all(
      (await page.locator('[data-card]').all()).map((card) =>
        card.boundingBox(),
      ),
    );
    boxes.forEach((box) => {
      expect(box && y > box.y && y < box.y + box.height).toBe(false);
    });
  };

  await inTheClear();

  // With a browser's own bars open, the cards leave even less.
  const complaints: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('cannot fit')) complaints.push(message.text());
  });
  await page.setViewportSize(SHORTEST);
  // Once the map has its new shape: changing it stops the camera.
  await expectFollowed(page);
  // Still on its way to the newest position, as a truck on the move always is.
  await drive(page, true, 4);
  await page.getByRole('button', { name: 'Show all trails' }).click();
  await expect(
    page.getByRole('button', { name: 'Follow my truck' }),
  ).toBeVisible();

  // All along the trail, not only where the truck was. A jump leaves it without a direction, drawn as a dot.
  for (const share of [0, 0.25, 0.5, 0.75, 1]) {
    await move(page, [
      { spot: pointAlong(oneWay, (oneWay?.length ?? 0) * share) },
    ]);
    await expect(async () => {
      const { x, y } = await middleOf(page.locator('.maplibregl-marker svg'));
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(SHORTEST.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(SHORTEST.height);
    }).toPass({ timeout: 10_000 });
  }

  expect(complaints).toEqual([]);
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
