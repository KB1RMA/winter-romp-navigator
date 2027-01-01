/** Stands in for the API, with made-up people, groups and reports for every view to show. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type {
  Account,
  AdminGroup,
  Announcement,
  FlaggedReport,
  GroupState,
  MapPack,
  Member,
  OrganizerStats,
  PendingUser,
  PublishedGroup,
  RegisteredUser,
  RegistrationDetails,
  ReportFeed,
  Roles,
} from '@romp/shared';

const ROOT = join(import.meta.dirname, '../../..');
const MINUTE = 60_000;
const now = Date.now();

/** The map `npm install` built: the sample one, unless this computer has the real one. */
export const pack = JSON.parse(
  readFileSync(join(ROOT, 'data/romp-pack.json'), 'utf8'),
) as MapPack;
const { center, placeId } = (() => {
  const [place] = pack.places.features;
  if (!place) throw new Error('The map has no places');
  const [lon, lat] = place.geometry.coordinates;

  return { center: { lat, lon }, placeId: `place:${place.properties.id}` };
})();
export const PLACE_ID = placeId;

export const ADMIN: Account = {
  email: 'admin@example.com',
  connections: [{ id: '1', provider: 'google' }],
  administrator: true,
  roles: ['admin'],
  permissions: ['moderate', 'announce', 'people', 'roles', 'simulate'],
  year: 2027,
  registrations: [
    {
      id: 1,
      year: 2027,
      name: 'Kim Reed',
      vehicle: '1995 Discovery',
      partySize: 2,
    },
  ],
  request: null,
  access: { allowed: true },
};

/** What the browser remembers once it has joined `GROUP`. */
export const JOINED = {
  code: 'ABC234',
  token: 'pretend',
  owner: 'admin@example.com',
};

const member = (id: string, changes: Partial<Member>): Member => ({
  id,
  name: 'Lee',
  truck: '1972 Series III, blue',
  leader: false,
  simulated: false,
  position: null,
  ...changes,
});

const positioned = (minutes: number, accuracy = 5): Member['position'] => ({
  ...center,
  accuracy,
  heading: null,
  speed: null,
  at: now - minutes * MINUTE,
  source: 'app',
});

const GROUP: GroupState = {
  id: 'group-1',
  code: JOINED.code,
  name: 'Series trucks',
  tag: 'Slow and steady',
  published: true,
  radio: { service: 'gmrs', channel: 7 },
  nearby: null,
  requests: [],
  members: [
    member('1', { leader: true, position: positioned(1) }),
    member('2', { name: 'Max', position: positioned(40) }),
    member('3', { name: 'Kim', truck: '', watching: true }),
    member('4', { name: 'Robin' }),
    member('5', { name: 'Sam', position: positioned(2, 143) }),
  ],
};

const published = (
  id: string,
  changes: Partial<PublishedGroup>,
): PublishedGroup => ({
  id,
  name: 'Series trucks',
  tag: 'Slow and steady',
  trucks: 4,
  ...center,
  at: now - MINUTE,
  simulated: false,
  ...changes,
});

const adminGroup = (id: string, changes: Partial<AdminGroup>): AdminGroup => ({
  id,
  name: 'Series trucks',
  tag: 'Slow and steady',
  published: true,
  sharing: 4,
  onTrails: 3,
  at: now - MINUTE,
  flags: 0,
  removed: false,
  simulated: false,
  ...changes,
});

const report = (
  id: string,
  changes: Partial<FlaggedReport>,
): FlaggedReport => ({
  id,
  obstacleId: PLACE_ID,
  obstacleName: '',
  condition: 'winch',
  note: 'Deep ruts on the left side.',
  photo: false,
  at: now - 30 * MINUTE,
  confirmations: 2,
  confirmedAt: now - 5 * MINUTE,
  flagged: false,
  flags: 0,
  ...changes,
});

const REPORTS = [
  report('00000000-0000-4000-8000-000000000001', { photo: true }),
  report('00000000-0000-4000-8000-000000000002', {
    condition: 'blocked',
    flagged: true,
    flags: 3,
  }),
  report('00000000-0000-4000-8000-000000000003', {
    condition: 'easy',
    at: now - 3 * 24 * 60 * MINUTE,
    confirmations: 0,
    confirmedAt: null,
  }),
];

const pending = (
  userId: string,
  changes: Partial<PendingUser>,
): PendingUser => ({
  userId,
  email: `${userId}@example.com`,
  name: 'Robin Reed',
  message: 'From Bangor',
  attending: 'registered',
  registeredAs: 'Robin Reed',
  vehicle: '1995 Discovery, green',
  status: 'pending',
  createdAt: now - 60 * MINUTE,
  ...changes,
});

const user = (
  userId: string,
  changes: Partial<RegisteredUser>,
): RegisteredUser => ({
  userId,
  email: `${userId}@example.com`,
  name: 'Robin Reed',
  vehicles: ['1995 Discovery, green'],
  status: 'approved',
  roles: [],
  createdAt: now - 60 * MINUTE,
  ...changes,
});

const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 1,
    title: 'Lunch at noon',
    body: 'Meet at the clearing.',
    createdAt: now - 20 * MINUTE,
  },
];

const ROLES: Roles = {
  roles: [
    {
      id: 'admin',
      name: 'Administrator',
      permissions: ADMIN.permissions ?? [],
    },
    { id: 'moderator', name: 'Moderator', permissions: ['moderate'] },
  ],
  members: [
    { id: null, email: 'admin@example.com', role: 'admin', addedAt: null },
    { id: 1, email: 'lee@example.com', role: 'moderator', addedAt: now },
  ],
};

const ANSWERS = {
  '/map': pack,
  '/announcements': ANNOUNCEMENTS,
  '/reports': {
    version: 1,
    photos: true,
    obstacles: [],
    reports: REPORTS,
  } satisfies ReportFeed,
  '/event/groups': [
    published('group-1', {}),
    published('group-2', { name: 'Practice', simulated: true }),
    published('group-3', { name: 'Beginners', approximate: true }),
  ],
  [`/groups/${JOINED.code}`]: GROUP,
  [`/groups/${JOINED.code}/simulated-members`]: [
    member('5', { name: 'Pat', simulated: true, position: positioned(1) }),
  ],
  '/admin/access-requests': [
    pending('robin', {}),
    pending('jo', { name: '', message: '', attending: null, vehicle: null }),
    pending('sam', { name: 'Sam Hill', status: 'declined' }),
  ],
  '/admin/users': [
    user('robin', {}),
    user('lee', { roles: [{ id: 1, role: 'moderator' }] }),
    user('jo', { name: '', vehicles: [], status: 'pending' }),
  ],
  '/admin/roles': ROLES,
  '/admin/registrations': [
    {
      id: 1,
      year: 2027,
      name: 'Robin Reed',
      vehicle: '1995 Discovery',
      partySize: 2,
      entryId: '101',
      email: 'robin@example.com',
      users: [{ id: 'robin', email: 'robin@example.com', via: 'email' }],
    },
  ] satisfies RegistrationDetails[],
  '/organizer/announcements': ANNOUNCEMENTS,
  '/organizer/reports/all': REPORTS,
  '/organizer/groups': [
    adminGroup('group-1', { flags: 2 }),
    adminGroup('group-2', { name: 'Practice', simulated: true }),
    adminGroup('group-3', { name: 'Rude name', flags: 5, removed: true }),
  ],
  '/organizer/stats': {
    trucksOnTrails: 3,
    trucksSharing: 4,
    groups: [],
  } satisfies OrganizerStats,
};

/**
 * Answers every call the page makes. Null is nobody signed in. What is not here gets the answer the
 * API gives for something it does not have.
 */
export const answerAs = (page: Page, account: Account | null) =>
  page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path.endsWith('/photo'))
      return route.fulfill({ path: join(ROOT, 'apps/site/public/icon.png') });
    if (!account)
      return route.fulfill({
        status: 401,
        json: { error: 'Sign in first', reason: 'sign-in' },
      });
    const answers: Record<string, unknown> = {
      ...ANSWERS,
      '/account': account,
    };

    return path in answers
      ? route.fulfill({ json: answers[path] })
      : route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
