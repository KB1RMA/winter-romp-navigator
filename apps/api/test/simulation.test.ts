import type {
  GroupState,
  LngLat,
  Member,
  Membership,
  OrganizerStats,
  PublishedGroup,
  SimulationStatus,
} from '@romp/shared';
import {
  applyD1Migrations,
  createExecutionContext,
  type D1Migration,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import {
  convoy,
  QUIET_AFTER_MS,
  type Simulation,
  simulatedMembers,
  simulatedReports,
} from '../src/simulation';

// Invented: north from the equator, where a thousandth of a degree is about 111 m.
const LINE: LngLat[] = [
  [10, 0],
  [10, 0.004],
];
const START = 1_800_000_000_000;
const MINUTE = 60_000;
const ORGANIZER = 'test-organizer';

const hub = env.EVENT_HUB.getByName('event');

// Checking for an administrator's session reads the database.
beforeAll(() =>
  applyD1Migrations(
    env.DB,
    (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS,
  ),
);

const sendPush = vi.fn();

const call = (
  method: string,
  path: string,
  {
    body,
    token,
    simulation = 'on',
  }: { body?: unknown; token?: string; simulation?: 'on' | 'off' } = {},
) =>
  worker.fetch(
    new Request(`https://api.test/v1${path}`, {
      method,
      headers: {
        'X-Event-Code': 'test-event',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? null : JSON.stringify(body),
    }),
    {
      ...env,
      SIMULATION: simulation,
      PUSH_QUEUE: { ...env.PUSH_QUEUE, send: sendPush, sendBatch: sendPush },
    },
    createExecutionContext(),
  );

const start = (options: Record<string, unknown> = {}) =>
  call('PUT', '/organizer/simulation', {
    token: ORGANIZER,
    body: {
      groups: 3,
      minutes: 30,
      routes: [{ line: LINE, oneWay: false }],
      ...options,
    },
  });
const stop = () =>
  call('DELETE', '/organizer/simulation', { token: ORGANIZER });
const groups = async (simulation: 'on' | 'off' = 'on') =>
  (await call('GET', '/event/groups', { simulation })).json<PublishedGroup[]>();
const stats = async () =>
  (
    await call('GET', '/organizer/stats', { token: ORGANIZER })
  ).json<OrganizerStats>();
const createGroup = async () =>
  (
    await call('POST', '/groups', {
      body: { group: { name: 'Real' }, member: { name: 'Pat' } },
    })
  ).json<Membership>();
const membersFor = async ({ group, token }: Membership) =>
  (
    await call('GET', `/groups/${group.code}/simulated-members`, { token })
  ).json<Member[]>();
const stored = () =>
  runInDurableObject(hub, (_, { storage }) => storage.get('simulation'));

afterEach(async () => {
  vi.restoreAllMocks();
  await stop();
});

describe('who can run a simulation', () => {
  it('is off for the real event', () => {
    const { REAL_EVENT_VARS } = env as unknown as {
      REAL_EVENT_VARS: Record<string, unknown>;
    };

    expect(REAL_EVENT_VARS.SIMULATION).toBe('off');
  });

  it.each(['GET', 'PUT', 'DELETE'])(
    'refuses %s where it is off, even with the organizer key',
    async (method) => {
      const response = await call(method, '/organizer/simulation', {
        token: ORGANIZER,
        simulation: 'off',
        ...(method === 'PUT'
          ? {
              body: {
                groups: 3,
                minutes: 30,
                routes: [{ line: LINE, oneWay: false }],
              },
            }
          : {}),
      });

      expect(response.status).toBe(403);
      expect(await stored()).toBeUndefined();
    },
  );

  it('shows nothing where it is off, even if one is stored', async () => {
    const membership = await createGroup();
    await start({ groupCode: membership.group.code });

    expect(await groups('off')).toEqual([]);

    const members = await call(
      'GET',
      `/groups/${membership.group.code}/simulated-members`,
      { token: membership.token, simulation: 'off' },
    );

    expect(await members.json()).toEqual([]);
  });

  it('needs the organizer key', async () => {
    const response = await call('PUT', '/organizer/simulation', {
      token: 'guess',
      body: {},
    });

    expect(response.status).toBe(401);
  });

  it.each([
    { groups: 50 },
    { minutes: 10_000 },
    { routes: [] },
    { routes: [{ line: [[10, 0]], oneWay: false }] },
  ])('refuses %j', async (options) => {
    expect((await start(options)).status).toBe(400);
  });
});

describe('a running simulation', () => {
  it('shows marked groups to everyone', async () => {
    const response = await start({ groups: 5 });

    expect(response.status).toBe(201);
    expect(await response.json<SimulationStatus>()).toMatchObject({
      groups: 5,
      members: 0,
    });

    const shown = await groups();

    expect(shown).toHaveLength(5);
    expect(
      shown.every(
        ({ name, simulated }) => simulated && name.startsWith('Simulated '),
      ),
    ).toBe(true);
  });

  it('never counts as real trucks or sends a notification', async () => {
    const before = await stats();
    const { group } = await createGroup();
    await start({ groupCode: group.code });

    expect(await stats()).toEqual(before);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('cannot be asked to join', async () => {
    await start();
    const [first] = await groups();
    const nearby = await call('POST', '/nearby', {
      body: { lat: first?.lat, lon: first?.lon },
    });

    expect(await nearby.json()).toEqual([]);
    expect(
      (
        await call('POST', `/nearby/${first?.id}/requests`, {
          body: {
            member: { name: 'Pat' },
            position: { lat: first?.lat, lon: first?.lon },
          },
        })
      ).status,
    ).toBe(404);
  });

  it('adds members to one group only, apart from the real ones', async () => {
    const mine = await createGroup();
    const other = await createGroup();
    await start({ groupCode: mine.group.code });
    const members = await membersFor(mine);

    expect(members).toHaveLength(4);
    expect(
      members.every(
        ({ name, simulated, leader }) =>
          simulated && !leader && name.startsWith('Simulated '),
      ),
    ).toBe(true);
    expect(await membersFor(other)).toEqual([]);

    const real = await (
      await call('GET', `/groups/${mine.group.code}`, { token: mine.token })
    ).json<GroupState>();

    expect(real.members).toMatchObject([{ name: 'Pat', simulated: false }]);
    expect(
      (
        await call('GET', `/groups/${mine.group.code}/simulated-members`, {
          token: other.token,
        })
      ).status,
    ).toBe(401);
  });

  it('refuses a group that does not exist', async () => {
    expect((await start({ groupCode: 'ZZZZZZ' })).status).toBe(404);
  });

  it('removes everything when stopped', async () => {
    const membership = await createGroup();
    await start({ groupCode: membership.group.code });
    await stop();

    expect(await groups()).toEqual([]);
    expect(await membersFor(membership)).toEqual([]);
    expect(await stored()).toBeUndefined();
  });

  it('ends by itself, and then deletes everything', async () => {
    await start({ minutes: 5 });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * MINUTE);

    expect(await groups()).toEqual([]);

    await runDurableObjectAlarm(hub);

    expect(await stored()).toBeUndefined();
  });
});

describe('where simulated trucks are', () => {
  const simulation: Simulation = {
    groups: 3,
    routes: [{ line: LINE, oneWay: false }],
    groupId: 'mine',
    startedAt: START,
    endsAt: START + 60 * MINUTE,
  };
  const at = (now: number) => simulatedReports(simulation, now);

  it('includes one moving, one stopped and one gone quiet', () => {
    const [moving, stopped, quiet] = at(START + 10 * MINUTE);
    const [movingLater, stoppedLater, quietLater] = at(START + 11 * MINUTE);

    expect(movingLater?.trucks[0]?.lat).not.toBe(moving?.trucks[0]?.lat);
    expect(movingLater?.trucks[0]?.at).toBe(START + 11 * MINUTE);
    expect(stoppedLater?.trucks[0]?.lat).toBe(stopped?.trucks[0]?.lat);
    expect(stoppedLater?.trucks[0]?.at).toBe(START + 11 * MINUTE);
    expect(quietLater).toEqual(quiet);
    expect(quiet?.trucks[0]?.at).toBe(START + QUIET_AFTER_MS);
  });

  it('gives members the same cases, and one who is not sharing', () => {
    const ages = simulatedMembers(simulation, START + 10 * MINUTE).map(
      ({ position }) => position && START + 10 * MINUTE - position.at,
    );

    expect(ages).toEqual([0, 0, 8 * MINUTE, null]);
  });

  it('only ever drives forward on a one-way route', () => {
    const route = { line: LINE, oneWay: true };
    const steps = Array.from({ length: 400 }, (_, index) => index * 5);
    const places = steps.flatMap((driven) => convoy(route, driven, 3));

    expect(places).toHaveLength(1200);
    expect(places.every(({ heading }) => heading === 0)).toBe(true);

    // From one step to the next, a truck gains ground, waits, or starts over.
    const lead = steps.flatMap((driven) => convoy(route, driven, 1));

    expect(
      lead
        .slice(1)
        .every(
          ({ lat }, index) => lat < 0.0001 || lat >= (lead[index]?.lat ?? 0),
        ),
    ).toBe(true);
  });

  it('turns back at the end of a two-way route', () => {
    const headings = [100, 700].map(
      (driven) => convoy({ line: LINE, oneWay: false }, driven, 1)[0]?.heading,
    );

    expect(headings).toEqual([0, 180]);
  });
});
