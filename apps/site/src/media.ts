/**
 * Static assets ignore `Range`, and Safari asks for video in ranges, so the Worker cuts them.
 * `null` stands for a range that lies outside the file.
 */
export const byteRange = (
  header: string,
  size: number,
): [start: number, end: number] | null | undefined => {
  // Anything else, such as several ranges at once, is answered with the whole file.
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header) ?? [];
  if (from === undefined || to === undefined || (!from && !to))
    return undefined;
  if (from && to && Number(to) < Number(from)) return undefined;

  // `bytes=-500` means the last 500 bytes.
  const start = from ? Number(from) : Math.max(size - Number(to), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;

  return start < size && start <= end ? [start, end] : null;
};

export const video = async (request: Request, assets: Fetcher) => {
  const found = await assets.fetch(request.url, {
    method: request.method,
    headers: [...request.headers].filter(([name]) => name !== 'range'),
  });
  const headers = new Headers(found.headers);
  headers.set('Accept-Ranges', 'bytes');
  // The year-long rule goes by path, so it lands on a missing file too. Never keep that.
  if (found.status >= 400) headers.set('Cache-Control', 'no-store');

  const header = request.headers.get('Range');
  const condition = request.headers.get('If-Range');
  const unchanged = !condition || condition === found.headers.get('ETag');
  if (request.method !== 'GET' || found.status !== 200 || !header || !unchanged)
    return new Response(found.body, { status: found.status, headers });

  const file = await found.arrayBuffer();
  const range = byteRange(header, file.byteLength);
  if (range === undefined) return new Response(file, { headers });

  if (range === null) {
    headers.set('Content-Range', `bytes */${file.byteLength}`);
    headers.delete('Content-Length');

    return new Response(null, { status: 416, headers });
  }

  const [start, end] = range;
  headers.set('Content-Range', `bytes ${start}-${end}/${file.byteLength}`);
  headers.set('Content-Length', String(end - start + 1));

  return new Response(file.slice(start, end + 1), { status: 206, headers });
};
