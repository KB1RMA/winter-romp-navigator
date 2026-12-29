import type {
  Announcement,
  FlaggedGroup,
  GroupDetails,
  GroupState,
  GroupUpdate,
  JoinStatus,
  JoinTicket,
  Member,
  MemberDetails,
  Membership,
  NearbyFix,
  NearbyGroup,
  OrganizerStats,
  Position,
  PublishedGroup,
  SimulationStatus,
  StartSimulation,
} from '@romp/shared';
import { getAccountState } from '@/storage/accountState';
import { type SavedJoinRequest, type Session } from '@/storage/appState';

const configured: string | undefined = process.env.EXPO_PUBLIC_API_URL;
if (!configured && !__DEV__)
  console.error('EXPO_PUBLIC_API_URL was not set for this build');
const SERVER = configured ?? 'http://localhost:8787';
export const BASE = `${SERVER}/v1`;
/** The website's public pages, which the store listings link to as well. */
export const pageUrl = (page: 'privacy' | 'terms' | 'support') =>
  `https://nowhining.me/${page}`;
const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  /** Set by the server where the app must tell two answers with one status apart. */
  readonly reason: string | undefined;
  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

/** The server wants a sign-in, and this device has none or it has ended. */
export const needsSignIn = (error: unknown) =>
  error instanceof ApiError && error.reason === 'sign-in';

/** What this device believes about its account is out of date. */
export const needsAccountCheck = (error: unknown) =>
  needsSignIn(error) ||
  (error instanceof ApiError && error.reason === 'pending');

export const NO_CONNECTION = 'No connection. Check your signal and try again.';

/** Says who this is. */
export const sessionHeaders = (): Record<string, string> => {
  const { token } = getAccountState();

  return token ? { 'X-Session': token } : {};
};

export const request = async <T>(
  method: string,
  path: string,
  {
    body,
    token,
    headers,
  }: {
    body?: unknown;
    token?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<T> => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, TIMEOUT_MS);

  try {
    const response = await fetch(BASE + path, {
      method,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...sessionHeaders(),
        ...headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new ApiError(NO_CONNECTION, 0);
    });
    if (response.status === 204) return undefined as T;
    const data = (await response.json().catch(() => null)) as
      T | { error?: string; reason?: string } | null;

    if (!response.ok) {
      const { error, reason } = data ?? {};
      throw new ApiError(
        error ?? 'Something went wrong',
        response.status,
        reason,
      );
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
};

const group = ({ code }: Session) => `/groups/${code}`;
const nearby = (groupId: string) =>
  `/nearby/${encodeURIComponent(groupId)}/requests`;

export const api = {
  publishedGroups: () => request<PublishedGroup[]>('GET', '/event/groups'),
  flagGroup: (groupId: string, reporter: string) =>
    request<undefined>(
      'POST',
      `/event/groups/${encodeURIComponent(groupId)}/flag`,
      { headers: { 'X-Reporter': reporter } },
    ),
  removeMember: (session: Session, memberId: string) =>
    request<undefined>(
      'DELETE',
      `${group(session)}/members/${encodeURIComponent(memberId)}`,
      { token: session.token },
    ),
  flaggedGroups: (key: string) =>
    request<FlaggedGroup[]>('GET', '/organizer/groups/flagged', { token: key }),
  keepGroup: (key: string, groupId: string) =>
    request<undefined>(
      'POST',
      `/organizer/groups/${encodeURIComponent(groupId)}/keep`,
      { token: key },
    ),
  removeGroup: (key: string, groupId: string) =>
    request<undefined>(
      'DELETE',
      `/organizer/groups/${encodeURIComponent(groupId)}`,
      { token: key },
    ),
  announcements: () => request<Announcement[]>('GET', '/announcements'),

  createGroup: (details: GroupDetails, member: MemberDetails) =>
    request<Membership>('POST', '/groups', {
      body: { group: details, member },
    }),
  joinGroup: (code: string, member: MemberDetails) =>
    request<Membership>('POST', `/groups/${encodeURIComponent(code)}/members`, {
      body: member,
    }),
  updateGroup: (session: Session, changes: GroupUpdate) =>
    request<GroupState>('PATCH', group(session), {
      token: session.token,
      body: changes,
    }),
  simulatedMembers: (session: Session) =>
    request<Member[]>('GET', `${group(session)}/simulated-members`, {
      token: session.token,
    }),
  updateTruck: (session: Session, truck: string) =>
    request<GroupState>('PATCH', `${group(session)}/members/me`, {
      token: session.token,
      body: { truck },
    }),
  leaveGroup: (session: Session) =>
    request<undefined>('DELETE', `${group(session)}/members/me`, {
      token: session.token,
    }),
  sendPosition: (session: Session, position: Position) =>
    request<undefined>('PUT', `${group(session)}/position`, {
      token: session.token,
      body: position,
    }),
  clearPosition: (session: Session) =>
    request<undefined>('DELETE', `${group(session)}/position`, {
      token: session.token,
    }),

  openNearby: (session: Session, position: NearbyFix) =>
    request<GroupState>('PUT', `${group(session)}/nearby`, {
      token: session.token,
      body: position,
    }),
  closeNearby: (session: Session) =>
    request<undefined>('DELETE', `${group(session)}/nearby`, {
      token: session.token,
    }),
  admit: (session: Session, requestId: string) =>
    request<undefined>(
      'POST',
      `${group(session)}/requests/${requestId}/admit`,
      { token: session.token },
    ),
  decline: (session: Session, requestId: string) =>
    request<undefined>('DELETE', `${group(session)}/requests/${requestId}`, {
      token: session.token,
    }),

  nearbyGroups: (position: NearbyFix) =>
    request<NearbyGroup[]>('POST', '/nearby', { body: position }),
  askToJoin: (groupId: string, member: MemberDetails, position: NearbyFix) =>
    request<JoinTicket>('POST', nearby(groupId), {
      body: { member, position },
    }),
  joinStatus: ({ groupId, token }: SavedJoinRequest) =>
    request<JoinStatus>('GET', `${nearby(groupId)}/me`, { token }),
  cancelRequest: ({ groupId, token }: SavedJoinRequest) =>
    request<undefined>('DELETE', `${nearby(groupId)}/me`, { token }),

  organizerStats: (key: string) =>
    request<OrganizerStats>('GET', '/organizer/stats', { token: key }),
  simulation: (key: string) =>
    request<SimulationStatus | null>('GET', '/organizer/simulation', {
      token: key,
    }),
  startSimulation: (key: string, simulation: StartSimulation) =>
    request<SimulationStatus>('PUT', '/organizer/simulation', {
      token: key,
      body: simulation,
    }),
  stopSimulation: (key: string) =>
    request<undefined>('DELETE', '/organizer/simulation', { token: key }),
  announce: (key: string, announcement: { title: string; body: string }) =>
    request<Announcement>('POST', '/organizer/announcements', {
      token: key,
      body: announcement,
    }),
};

export const liveUrl = (session: Session) =>
  `${BASE.replace(/^http/, 'ws')}${group(session)}/live`;
