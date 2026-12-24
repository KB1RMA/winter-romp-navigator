import type {
  FlaggedReport,
  NewReport,
  ReportFeed,
  SavedReport,
} from '@romp/shared';
import { File, UploadType } from 'expo-file-system';
import { getReporterKey } from '@/storage/reportStore';
import { ApiError, attendeeHeaders, BASE, request } from './api';

const UPLOAD_TIMEOUT_MS = 60_000;

const reporter = async () => ({ 'X-Reporter': await getReporterKey() });

const send = async <T>(method: string, path: string, body?: unknown) =>
  request<T>(method, `/reports/${path}`, {
    headers: await reporter(),
    ...(body === undefined ? {} : { body }),
  });

const messageIn = (body: string) => {
  try {
    return (JSON.parse(body) as { error?: string }).error;
  } catch {
    return undefined;
  }
};

export const reportApi = {
  /** Undefined if nothing changed since that version. */
  feed: async (version: number | null) =>
    request<ReportFeed | undefined>(
      'GET',
      version === null ? '/reports' : `/reports?version=${version}`,
      // So the server can say which reports are by someone blocked here.
      { headers: await reporter() },
    ),
  save: (id: string, report: NewReport) => send<SavedReport>('PUT', id, report),
  remove: (id: string) => send<undefined>('DELETE', id),
  confirm: (id: string, at: number) =>
    send<undefined>('PUT', `${id}/confirmation`, { at }),
  flag: (id: string) => send<undefined>('PUT', `${id}/flag`),
  block: (id: string) => send<undefined>('PUT', `${id}/block`),

  sendPhoto: async (id: string, photo: File) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, UPLOAD_TIMEOUT_MS);

    try {
      const { status, body } = await photo
        .upload(`${BASE}/reports/${id}/photo`, {
          httpMethod: 'PUT',
          uploadType: UploadType.BINARY_CONTENT,
          mimeType: 'image/jpeg',
          headers: {
            ...attendeeHeaders(),
            ...(await reporter()),
            'Content-Type': 'image/jpeg',
          },
          signal: controller.signal,
        })
        .catch(() => {
          throw new ApiError('No connection', 0);
        });
      if (status >= 300)
        throw new ApiError(messageIn(body) ?? 'Something went wrong', status);
    } finally {
      clearTimeout(timer);
    }
  },
  fetchPhoto: (id: string, to: File) =>
    File.downloadFileAsync(`${BASE}/reports/${id}/photo`, to, {
      headers: attendeeHeaders(),
      idempotent: true,
    }),

  // Organizers
  flagged: (key: string) =>
    request<FlaggedReport[]>('GET', '/organizer/reports', { token: key }),
  fetchFlaggedPhoto: (key: string, id: string, to: File) =>
    File.downloadFileAsync(`${BASE}/organizer/reports/${id}/photo`, to, {
      headers: { Authorization: `Bearer ${key}` },
      idempotent: true,
    }),
  keep: (key: string, id: string) =>
    request<undefined>('POST', `/organizer/reports/${id}/keep`, { token: key }),
  removeAny: (key: string, id: string) =>
    request<undefined>('DELETE', `/organizer/reports/${id}`, { token: key }),
};
