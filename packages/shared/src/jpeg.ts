const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;

/** Only what is needed to draw the picture: tables, frames and restart intervals. */
const isPicture = (marker: number) =>
  (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc8) ||
  marker === 0xdb ||
  marker === 0xdd;
const isFrame = (marker: number) =>
  marker >= 0xc0 &&
  marker <= 0xcf &&
  marker !== 0xc4 &&
  marker !== 0xc8 &&
  marker !== 0xcc;

const word = (bytes: Uint8Array, at: number) =>
  ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);

/** Escaped data bytes and restart markers belong to the compressed data around them. */
const isPartOfScan = (marker = 0) =>
  marker === 0 || (marker >= 0xd0 && marker <= 0xd7);

/** Where the compressed data starting at `from` ends: at the next real marker. */
const endOfScan = (bytes: Uint8Array, from: number) => {
  let next = bytes.indexOf(0xff, from);
  while (next !== -1 && isPartOfScan(bytes[next + 1]))
    next = bytes.indexOf(0xff, next + 2);

  return next === -1 ? bytes.length : next;
};

export type CleanPhoto = {
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
};

/**
 * Rewrites a JPEG with nothing in it but the picture. Location, camera, thumbnails, comments
 * and anything after the end are left out. Null if it is not a JPEG it can fully read.
 *
 * It keeps only the parts it knows, so an unknown kind of metadata is dropped too.
 */
export const cleanJpeg = (bytes: Uint8Array): CleanPhoto | null => {
  if (bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let size: { width: number; height: number } | null = null;
  let scans = 0;
  let at = 2;

  while (at < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1] ?? 0;

    // Any number of 0xff may come before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }

    if (marker === EOI) {
      if (!size || scans === 0) return null;
      const parts = [...kept, bytes.subarray(at, at + 2)];
      const clean = new Uint8Array(
        parts.reduce((total, part) => total + part.length, 0),
      );
      parts.reduce((offset, part) => {
        clean.set(part, offset);

        return offset + part.length;
      }, 0);

      return { bytes: clean, ...size };
    }

    const length = word(bytes, at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (isFrame(marker))
      size = { height: word(bytes, at + 5), width: word(bytes, at + 7) };

    if (marker === SOS) {
      const stop = endOfScan(bytes, end);
      kept.push(bytes.subarray(at, stop));
      scans += 1;
      at = stop;
    } else {
      if (isPicture(marker)) kept.push(bytes.subarray(at, end));
      at = end;
    }
  }

  return null;
};
