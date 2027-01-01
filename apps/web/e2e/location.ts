/** A made-up position for this device, and a truck to drive with it. */
import type { Locator, Page } from '@playwright/test';
import type { Network } from '../../mobile/src/model/network.ts';
import {
  bearingBetween,
  pointAlong,
} from '../../mobile/src/model/trailMatch.ts';
import { pack } from './api.ts';

type Pretend = {
  move: (coords: object, age?: number) => void;
  /** Stops reporting, as without a signal, so that the last position gets old. */
  lose: () => void;
  fail: (code: number) => void;
  /** Moves the device's own clock, as when a phone corrects it. */
  shiftClock: (ms: number) => void;
  /** How many are listening, and how often the position was asked for again. */
  state: () => { watching: number; asked: number };
};

/** In place of the browser's own, which cannot be given a heading or refuse. */
export const pretendLocation = (page: Page) =>
  page.addInitScript(() => {
    const watches = new Map<
      number,
      { hear: PositionCallback; fail: PositionErrorCallback }
    >();
    const counts = { asked: 0, shift: 0, watch: 0 };
    const last: { coords: object | null } = { coords: null };

    const report = (coords: object, age: number) => {
      watches.forEach(({ hear }) => {
        hear({ coords, timestamp: Date.now() - age } as GeolocationPosition);
      });
    };

    // As a phone does, so that a slow computer never takes the truck for lost.
    setInterval(() => {
      if (last.coords) report(last.coords, 0);
    }, 1_000);
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() + counts.shift;
    Object.assign(window, {
      pretend: {
        move: (coords: object, age = 0) => {
          last.coords = coords;
          report(coords, age);
        },
        lose: () => {
          last.coords = null;
        },
        fail: (code: number) => {
          watches.forEach((watch) => {
            watch.fail({ code } as GeolocationPositionError);
          });
        },
        shiftClock: (ms: number) => {
          counts.shift += ms;
        },
        state: () => ({ watching: watches.size, asked: counts.asked }),
      },
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        watchPosition: (
          hear: PositionCallback,
          fail: PositionErrorCallback,
        ) => {
          counts.watch += 1;
          watches.set(counts.watch, { hear, fail });

          return counts.watch;
        },
        // Stays quiet, so that a position can get old.
        getCurrentPosition: () => {
          counts.asked += 1;
        },
        clearWatch: (watch: number) => {
          watches.delete(watch);
        },
      },
    });
  });

type Report = { spot: readonly number[]; heading?: number; age?: number };

/** In one go: each trip to the page waits for the map to draw, which is slow without a graphics card. */
export const move = (page: Page, reports: Report[]) =>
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

export const fail = (page: Page, code: number) =>
  page.evaluate((given) => {
    (window as unknown as { pretend: Pretend }).pretend.fail(given);
  }, code);

export const lose = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { pretend: Pretend }).pretend.lose();
  });

export const shiftClock = (page: Page, ms: number) =>
  page.evaluate((by) => {
    (window as unknown as { pretend: Pretend }).pretend.shiftClock(by);
  }, ms);

export const listening = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { pretend: Pretend }).pretend.state(),
  );

export const { trails } = pack.network as unknown as Network;
export const oneWay = (() => {
  const [longest] = trails
    .filter((trail) => trail.oneWay !== null)
    .sort((a, b) => b.length - a.length);
  if (!longest) throw new Error('The map has no one-way trail');

  return longest;
})();

/** Meters apart, and how many positions: far enough to be sure of the trail and the way. */
export const STEP_M = 5;
export const STEPS = 30;

export const signOf = (allowed: boolean) =>
  (oneWay.oneWay === 'forward') === allowed ? 1 : -1;
export const alongAt = (allowed: boolean, step: number) =>
  oneWay.length / 2 + signOf(allowed) * step * STEP_M;

/** Drives along the middle of the longest one-way trail, the right way or against it. */
export const drive = async (page: Page, allowed: boolean, from = 0) => {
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

/** Fewer pixels, for the tests that follow on the map. */
export const QUICK_TO_DRAW = { width: 800, height: 450 };

export const middleOf = async (shape: Locator) => {
  const box = await shape.boundingBox();
  if (!box) throw new Error('Not drawn');

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

export const puck = (page: Page) => page.locator('.maplibregl-marker path');

/** Collects whatever leaves this device that changes something or says where it is. */
export const watchSent = (page: Page) => {
  const sent: string[] = [];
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

  return sent;
};
