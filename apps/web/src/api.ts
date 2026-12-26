/** The site's calls to the API. The Worker adds the session, which scripts cannot read. */
import { eventCode, reporterKey } from './stored';

export class ApiError extends Error {
  readonly status: number;
  readonly reason: string | undefined;
  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong';

type Options = {
  body?: unknown;
  /** Sent as it is, such as a photo. */
  file?: Blob;
  headers?: Record<string, string>;
};

const answer = async (
  method: string,
  path: string,
  { body, file, headers }: Options,
) => {
  const code = eventCode();
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(file ? { 'Content-Type': file.type } : {}),
      ...(code ? { 'X-Event-Code': code } : {}),
      'X-Reporter': reporterKey(),
      ...headers,
    },
    body: file ?? (body === undefined ? null : JSON.stringify(body)),
  }).catch(() => {
    throw new ApiError('No connection. Check your signal and try again.', 0);
  });

  if (!response.ok) {
    const { error, reason } =
      ((await response.json().catch(() => null)) as {
        error?: string;
        reason?: string;
      } | null) ?? {};
    throw new ApiError(
      error ?? 'Something went wrong',
      response.status,
      reason,
    );
  }

  return response;
};

export const call = async <T = undefined>(
  method: string,
  path: string,
  options: Options = {},
): Promise<T> => {
  const response = await answer(method, path, options);

  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
};

export const fetchFile = async (path: string) =>
  (await answer('GET', path, {})).blob();
