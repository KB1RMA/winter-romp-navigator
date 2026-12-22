/**
 * Ground heights from the lidar survey, about 2 m apart. `scripts/pack-heights.mjs` writes them.
 *
 * Only for drawing. Grades and distances shown as text come from the surveyed profiles in the trail network.
 */
export type HeightGrid = {
  west: number;
  south: number;
  east: number;
  north: number;
  rows: number;
  columns: number;
  /** Meters above sea level at the lowest cell. */
  lowest: number;
  /** Meters per step. */
  step: number;
  /** Steps above the lowest cell, row by row from the northwest corner. */
  steps: Uint16Array;
};

export type HeightHeader = Omit<HeightGrid, 'steps'>;

/** How far past the survey the drawn ground takes to level out, as a share of the survey's width. */
const LEVELING = 0.12;

/** Undoes the packing, once the file is inflated: low bytes, then high bytes, of what each cell differs from a guess. */
export const unpackHeights = (
  bytes: Uint8Array,
  { rows, columns, ...rest }: HeightHeader,
): HeightGrid => {
  const cells = rows * columns;
  const steps = new Uint16Array(cells);
  // Each cell needs the ones before it, and there are over 2 million.
  steps.forEach((_, index) => {
    const first = index % columns === 0;
    const left = first ? 0 : (steps[index - 1] ?? 0);
    const above = steps[index - columns] ?? 0;
    const corner = first ? 0 : (steps[index - columns - 1] ?? 0);
    const surprise = (bytes[index] ?? 0) + (bytes[cells + index] ?? 0) * 256;
    steps[index] = surprise + left + above - corner;
  });

  return { ...rest, rows, columns, steps };
};

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/** The height the ground levels out to beyond the survey: halfway up, so neither side of it ends in a cliff. */
const levelOf = ({ steps, lowest, step }: HeightGrid) =>
  lowest + (steps.reduce((sum, value) => sum + value, 0) / steps.length) * step;

/**
 * Meters above sea level anywhere. Beyond the survey it eases to one level, because nothing is known there.
 */
export const heightReader = (grid: HeightGrid) => {
  const { west, south, east, north, rows, columns, steps, lowest, step } = grid;
  const level = levelOf(grid);
  const cell = (row: number, column: number) =>
    lowest + (steps[row * columns + column] ?? 0) * step;

  return (lon: number, lat: number) => {
    const x = ((lon - west) / (east - west)) * columns - 0.5;
    const y = ((north - lat) / (north - south)) * rows - 0.5;
    const insideX = clamp(x, 0, columns - 1.001);
    const insideY = clamp(y, 0, rows - 1.001);
    const column = Math.floor(insideX);
    const row = Math.floor(insideY);
    const right = insideX - column;
    const down = insideY - row;
    const ground =
      (cell(row, column) * (1 - right) + cell(row, column + 1) * right) *
        (1 - down) +
      (cell(row + 1, column) * (1 - right) +
        cell(row + 1, column + 1) * right) *
        down;
    const beyond = Math.max(
      Math.abs(x - insideX) / columns,
      Math.abs(y - insideY) / rows,
    );
    const eased = clamp(beyond / LEVELING, 0, 1);

    return ground + (level - ground) * eased * eased * (3 - 2 * eased);
  };
};

export const isSurveyed = (
  { west, south, east, north }: HeightHeader,
  [lon, lat]: readonly [number, number],
) => lon >= west && lon <= east && lat >= south && lat <= north;

/** One map tile of heights as red, green, blue and alpha, in the `terrarium` form MapLibre reads. */
export const heightTile = (
  heightAt: ReturnType<typeof heightReader>,
  { z, x, y, size }: { z: number; x: number; y: number; size: number },
) => {
  const world = 2 ** z;
  const lons = Array.from(
    { length: size },
    (_, column) => ((x + (column + 0.5) / size) / world) * 360 - 180,
  );
  const lats = Array.from(
    { length: size },
    (_, row) =>
      (Math.atan(
        Math.sinh(Math.PI * (1 - (2 * (y + (row + 0.5) / size)) / world)),
      ) *
        180) /
      Math.PI,
  );
  const pixels = new Uint8ClampedArray(size * size * 4);
  // Filled in place: a tile is a quarter of a million cells, made while the view moves.
  lats.forEach((lat, row) => {
    lons.forEach((lon, column) => {
      const value = Math.round((heightAt(lon, lat) + 32_768) * 256);
      const at = (row * size + column) * 4;
      pixels[at] = value >> 16;
      pixels[at + 1] = (value >> 8) & 255;
      pixels[at + 2] = value & 255;
      pixels[at + 3] = 255;
    });
  });

  return pixels;
};
