import { MapList } from '@romp/shared';
import { ApiError, BASE, NO_CONNECTION, sessionHeaders } from './api';

// Longer than other requests: it is the one large thing fetched, often on a weak signal.
const TIMEOUT_MS = 60_000;

const get = async (path: string, etag: string | null) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, TIMEOUT_MS);

  const lost = () => {
    throw new ApiError(NO_CONNECTION, 0);
  };

  try {
    const response = await fetch(`${BASE}/${path}`, {
      signal: controller.signal,
      headers: {
        ...sessionHeaders(),
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
    }).catch(lost);
    if (response.status === 304) return null;

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        reason?: string;
      } | null;
      throw new ApiError(
        body?.error ?? 'The map could not be downloaded',
        response.status,
        body?.reason,
      );
    }

    return {
      text: await response.text().catch(lost),
      etag: response.headers.get('ETag'),
    };
  } finally {
    clearTimeout(timer);
  }
};

/** The latest map, or null when the version named is still the latest. */
export const downloadLatestMap = (etag: string | null) => get('map', etag);

/** One revision, which never changes. */
export const downloadMap = async (id: number) => {
  const found = await get(`maps/${String(id)}`, null);
  if (!found) throw new ApiError('The map could not be downloaded', 304);

  return found.text;
};

/** The drone close-up, or null when the version named is still the one. */
export const downloadCloseUp = (etag: string | null) =>
  get('map/close-up', etag);

/** Which maps can be downloaded. */
export const downloadMapList = async () => {
  const found = await get('maps', null);

  return found ? MapList.parse(JSON.parse(found.text)) : null;
};
