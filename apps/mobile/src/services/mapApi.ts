import { ApiError, attendeeHeaders, BASE, NO_CONNECTION } from './api';

// Longer than other requests: it is the one large thing fetched, often on a weak signal.
const TIMEOUT_MS = 60_000;

/** The published map, or null when the version named is still the latest. */
export const downloadMap = async (etag: string | null) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, TIMEOUT_MS);

  const lost = () => {
    throw new ApiError(NO_CONNECTION, 0);
  };

  try {
    const response = await fetch(`${BASE}/map`, {
      signal: controller.signal,
      headers: {
        ...attendeeHeaders(),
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
