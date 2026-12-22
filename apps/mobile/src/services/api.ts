import type {
  Announcement,
  GroupState,
  GroupUpdate,
  MemberDetails,
  Membership,
  OrganizerStats,
  Position,
  PublishedGroup,
  PushDevice,
} from '@romp/shared';
import { getState, type Session } from '@/storage/appState';

const configured: string | undefined = process.env.EXPO_PUBLIC_API_URL;
if (!configured && !__DEV__)
  console.error('EXPO_PUBLIC_API_URL was not set for this build');
const BASE = `${configured ?? 'http://localhost:8787'}/v1`;
const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const request = async <T>(
  method: string,
  path: string,
  {
    body,
    token,
    eventCode,
  }: { body?: unknown; token?: string; eventCode?: string } = {},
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
        'X-Event-Code': eventCode ?? getState().eventCode,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new ApiError('No connection. Check your signal and try again.', 0);
    });
    if (response.status === 204) return undefined as T;
    const data = (await response.json().catch(() => null)) as
      T | { error?: string } | null;
    if (!response.ok)
      throw new ApiError(
        (data as { error?: string } | null)?.error ?? 'Something went wrong',
        response.status,
      );

    return data as T;
  } finally {
    clearTimeout(timer);
  }
};

const group = ({ code }: Session) => `/groups/${code}`;

export const api = {
  checkEventCode: (eventCode: string) =>
    request<PublishedGroup[]>('GET', '/event/groups', { eventCode }),
  publishedGroups: () => request<PublishedGroup[]>('GET', '/event/groups'),
  announcements: () => request<Announcement[]>('GET', '/announcements'),
  registerDevice: (device: PushDevice) =>
    request<undefined>('POST', '/devices', { body: device }),

  createGroup: (
    details: { name: string; tag: string },
    member: MemberDetails,
  ) =>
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

  organizerStats: (key: string) =>
    request<OrganizerStats>('GET', '/organizer/stats', { token: key }),
  announce: (key: string, announcement: { title: string; body: string }) =>
    request<Announcement>('POST', '/organizer/announcements', {
      token: key,
      body: announcement,
    }),
};

export const liveUrl = (session: Session) =>
  `${BASE.replace(/^http/, 'ws')}${group(session)}/live`;
