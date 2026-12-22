import { describe, expect, it } from 'vitest';
import { readRegistrations } from '../scripts/registrations-csv';

const HEADER =
  '"Name (First)","Name (Last)","Address (Street Address)",Phone,Email,"License Plate","Vehicle Year","Vehicle Model","Vehicle Color","Number of persons in your party","Entry Id"';

describe('the CSV export', () => {
  it('reads quotes, commas and line breaks, and drops what is not needed', () => {
    const { entries, problems } = readRegistrations(
      [
        `\uFEFF${HEADER}`,
        'Pat,"Lee, Jr.","1 Main St\nApt ""B""",555-0100,Pat@Example.com,ABC123,1995,"Discovery ""Disco""",Green,3,41',
        ',Sam,,,sam@example.com,,1967,Series IIA,,1,42',
        '',
      ].join('\r\n'),
    );
    expect(problems).toEqual([]);
    expect(entries).toEqual([
      {
        entryId: '41',
        email: 'pat@example.com',
        name: 'Pat Lee, Jr.',
        vehicle: '1995 Discovery "Disco" Green',
        partySize: 3,
      },
      {
        entryId: '42',
        email: 'sam@example.com',
        name: 'Sam',
        vehicle: '1967 Series IIA',
        partySize: 1,
      },
    ]);
  });

  it('reports entries it cannot use, without repeating personal data', () => {
    const { entries, problems } = readRegistrations(
      `${HEADER}\nPat,Lee,,,pat@example,,1995,Discovery,Green,3,41`,
    );
    expect(entries).toEqual([]);
    expect(problems).toEqual(['Entry 41: check email']);
  });

  it('stops when a column is missing or a row does not line up', () => {
    expect(() => readRegistrations('Email,Phone\npat@example.com,1')).toThrow(
      'Columns not found: Entry Id',
    );
    expect(() => readRegistrations(`${HEADER}\nPat,Lee`)).toThrow('Row 2');
  });
});
