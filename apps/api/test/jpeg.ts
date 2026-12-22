export const segment = (marker: number, body: Iterable<number>) => {
  const bytes = [...body];
  const length = bytes.length + 2;

  return [0xff, marker, length >> 8, length & 0xff, ...bytes];
};

/** The parts of a JPEG in the right order. The picture itself is nonsense. */
export const jpeg = ({
  width = 640,
  height = 480,
  extra = [],
  data = 8,
  scans = [Array.from({ length: data }, () => 0x55)],
}: {
  width?: number;
  height?: number;
  extra?: number[];
  data?: number;
  scans?: number[][];
} = {}) => {
  const table = segment(
    0xdb,
    Array.from({ length: 65 }, () => 1),
  );
  const frame = segment(0xc0, [
    8,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    1,
    1,
    0x11,
    0,
  ]);
  const codes = segment(
    0xc4,
    Array.from({ length: 17 }, () => 0),
  );

  return new Uint8Array([
    0xff,
    0xd8,
    ...extra,
    ...table,
    ...frame,
    ...codes,
    ...scans.flatMap((scan) => [
      ...segment(0xda, [1, 1, 0, 0, 63, 0]),
      ...scan,
    ]),
    0xff,
    0xd9,
  ]);
};
