import { RegistrationEntry } from '../../../packages/shared/src/accounts.ts';

/** Column titles in the form's export, in any order. Other columns are never read. */
const COLUMNS = {
  entryId: 'Entry Id',
  firstName: 'Name (First)',
  lastName: 'Name (Last)',
  email: 'Email',
  vehicleYear: 'Vehicle Year',
  vehicleModel: 'Vehicle Model',
  vehicleColor: 'Vehicle Color',
  partySize: 'Number of persons in your party',
};
type Row = Record<keyof typeof COLUMNS, string>;

/** Quoted fields may hold commas, line breaks and doubled quotes. */
const parseCsv = (text: string): string[][] =>
  (
    text.replace(/^\uFEFF/, '').match(/(?:[^"\r\n]|"(?:[^"]|"")*")+/g) ?? []
  ).map((record) =>
    [...`${record},`.matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g)].map(
      ([, quoted, plain]) =>
        (quoted?.replaceAll('""', '"') ?? plain ?? '').trim(),
    ),
  );

const toRows = (text: string): Row[] => {
  const [header = [], ...records] = parseCsv(text);
  const titles = header.map((title) => title.toLowerCase());
  const positions = Object.entries(COLUMNS).map(
    ([key, title]) => [key, titles.indexOf(title.toLowerCase())] as const,
  );
  const missing = Object.values(COLUMNS).filter(
    (title) => !titles.includes(title.toLowerCase()),
  );
  if (missing.length > 0)
    throw new Error(
      `Columns not found: ${missing.join(', ')}. The file has: ${header.join(', ')}`,
    );

  return records.map((record, index) => {
    if (record.length !== header.length)
      throw new Error(
        `Row ${index + 2} has ${record.length} columns, not ${header.length}`,
      );

    return Object.fromEntries(
      positions.map(([key, position]) => [key, record[position] ?? '']),
    ) as Row;
  });
};

const words = (...parts: string[]) => parts.filter(Boolean).join(' ');

/** Entries ready to import, and what was wrong with the rest. */
export const readRegistrations = (text: string) => {
  const results = toRows(text).map((row) => ({
    entryId: row.entryId,
    result: RegistrationEntry.safeParse({
      entryId: row.entryId,
      email: row.email,
      name: words(row.firstName, row.lastName),
      vehicle: words(row.vehicleYear, row.vehicleModel, row.vehicleColor),
      partySize: Number(row.partySize),
    }),
  }));

  return {
    entries: results.flatMap(({ result }) =>
      result.success ? [result.data] : [],
    ),
    problems: results.flatMap(({ entryId, result }) =>
      result.success
        ? []
        : [
            `Entry ${entryId || '(no id)'}: check ${[...new Set(result.error.issues.map(({ path }) => path.join('.')))].join(', ')}`,
          ],
    ),
  };
};
