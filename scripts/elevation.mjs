import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

/** Unpacks the grid that terrain.py writes: whole centimeters, each row stored as steps from the cell before. */
export const readCentimeters = (packed, rows, columns) => {
  const bytes = inflateSync(packed);
  const steps = new Int16Array(bytes.buffer, bytes.byteOffset, rows * columns);
  const centimeters = new Int32Array(steps.length);
  steps.forEach((step, index) => {
    centimeters[index] =
      step + (index % columns === 0 ? 0 : centimeters[index - 1]);
  });

  return centimeters;
};

/**
 * Returns a function from [lon, lat] to meters above sea level, or null outside the grid.
 */
export const readElevation = (headerFile, gridFile) => {
  if (!existsSync(headerFile) || !existsSync(gridFile)) return () => null;
  const { west, south, east, north, rows, columns } = JSON.parse(
    readFileSync(headerFile, 'utf8'),
  );
  const centimeters = readCentimeters(readFileSync(gridFile), rows, columns);

  return ([lon, lat]) => {
    const x = ((lon - west) / (east - west)) * columns - 0.5;
    const y = ((north - lat) / (north - south)) * rows - 0.5;
    const [column, row] = [Math.floor(x), Math.floor(y)];
    if (column < 0 || row < 0 || column + 1 >= columns || row + 1 >= rows)
      return null;
    const [right, down] = [x - column, y - row];
    const cell = (r, c) => centimeters[r * columns + c] / 100;

    return (
      (cell(row, column) * (1 - right) + cell(row, column + 1) * right) *
        (1 - down) +
      (cell(row + 1, column) * (1 - right) +
        cell(row + 1, column + 1) * right) *
        down
    );
  };
};
