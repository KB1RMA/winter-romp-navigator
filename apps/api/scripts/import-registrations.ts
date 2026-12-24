// Imports the registration form's CSV export. See docs/accounts.md > Importing registrations.
import { readFile } from 'node:fs/promises';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import type { ImportSummary } from '../../../packages/shared/src/accounts.ts';
import { eventYear } from '../src/accounts/event-year.ts';
import { readRegistrations } from './registrations-csv.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: 'string', default: 'http://localhost:8787' },
    email: { type: 'string' },
    year: { type: 'string', default: String(eventYear()) },
    'remove-missing': { type: 'boolean', default: false },
  },
});
const [file] = positionals;
if (!file || !values.email)
  throw new Error(
    'Usage: npm run registrations -w apps/api -- entries.csv --email you@example.com [--api URL] [--year YEAR] [--remove-missing]',
  );

const call = async (
  method: string,
  path: string,
  options: { body?: unknown; token?: string } = {},
) => {
  const response = await fetch(new URL(`/v1${path}`, values.api), {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? null : JSON.stringify(options.body),
  });
  if (!response.ok)
    throw new Error(`${method} ${path}: ${await response.text()}`);

  return response;
};

const { entries, problems } = readRegistrations(await readFile(file, 'utf8'));
console.log(
  [
    `${entries.length} entries for ${values.year}`,
    ...problems.map((problem) => `Skipped. ${problem}`),
  ].join('\n'),
);
if (problems.length > 0 && values['remove-missing'])
  throw new Error(
    'Fix the skipped entries first: --remove-missing would delete them.',
  );

const prompt = createInterface({ input: stdin, output: stdout });

const run = async (token: string) => {
  const request = {
    year: Number(values.year),
    entries,
    removeMissing: values['remove-missing'],
  };
  const send = async (dryRun: boolean) =>
    await (
      await call('POST', '/admin/registrations/import', {
        token,
        body: { ...request, dryRun },
      })
    ).json<ImportSummary>();

  const { added, updated, unchanged, missing } = await send(true);
  console.log(
    `${added} new, ${updated} changed, ${unchanged} the same. ${missing} saved before but not in this file${request.removeMissing ? ', which will be DELETED' : ', which stay'}.`,
  );

  if ((await prompt.question('Import? (y/N) ')).trim().toLowerCase() !== 'y') {
    console.log('Nothing was changed.');

    return;
  }

  await send(false);
  console.log('Imported.');
};

try {
  const { email } = values;
  await call('POST', '/auth/email-otp/send-verification-otp', {
    body: { email, type: 'sign-in' },
  });
  const otp = await prompt.question(`Code sent to ${email}: `);
  const { headers } = await call('POST', '/auth/sign-in/email-otp', {
    body: { email, otp },
  });
  const token = headers.get('set-auth-token');
  if (!token) throw new Error('The server did not start a session');

  try {
    await run(token);
  } finally {
    await call('DELETE', '/account/session', { token });
  }
} finally {
  prompt.close();
}
