import type {
  ImportSummary,
  RegistrationDetails,
  RegistrationEntry,
} from '@romp/shared';
import { useState } from 'react';
import { readRegistrations } from '../../../../api/scripts/registrations-csv';
import { call } from '../../api';
import { useAccount } from '../../useAccount';
import { useAction, useResource } from '../../useResource';
import { useWaiting } from '../../waiting';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

/** The same file and rules as `npm run registrations`: only the listed columns leave the browser. */
const Import = ({ year, onDone }: { year: number; onDone: () => void }) => {
  const { busy, problem, run } = useAction();
  const [file, setFile] = useState<{
    entries: RegistrationEntry[];
    problems: string[];
    /** Null when no row could be read. */
    summary: ImportSummary | null;
  } | null>(null);
  const [done, setDone] = useState(false);
  const send = (entries: RegistrationEntry[], dryRun: boolean) =>
    call<ImportSummary>('POST', '/admin/registrations/import', {
      body: { year, entries, dryRun },
    });

  return (
    <div className="stack card">
      <h3>{`Import registrations for ${String(year)}`}</h3>
      <p className="warning">
        Import real entries only once the organizer has agreed to share them.
      </p>
      <label>
        The form&apos;s CSV export
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(event) => {
            const [chosen] = event.target.files ?? [];
            setFile(null);
            setDone(false);
            if (!chosen) return;
            run(async () => {
              const { entries, problems } = readRegistrations(
                await chosen.text(),
              );
              setFile({
                entries,
                problems,
                summary: entries.length ? await send(entries, true) : null,
              });
            });
          }}
        />
      </label>
      {file ? (
        <>
          {file.problems.map((text) => (
            <p key={text} className="warning">{`Skipped. ${text}`}</p>
          ))}
          {file.summary ? (
            <>
              <p>{`${String(file.summary.added)} new, ${String(file.summary.updated)} changed, ${String(file.summary.unchanged)} the same. ${String(file.summary.missing)} saved before but not in this file, which stay.`}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  run(async () => {
                    await send(file.entries, false);
                    setFile(null);
                    setDone(true);
                    onDone();
                  });
                }}
              >
                Import
              </button>
            </>
          ) : (
            <p>No entry in this file can be imported.</p>
          )}
        </>
      ) : null}
      {done ? <p role="status">Imported.</p> : null}
      <Failure message={problem} />
    </div>
  );
};

const Registration = ({
  entry,
  onChange,
}: {
  entry: RegistrationDetails;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();

  return (
    <li className="card">
      <h3>{entry.name}</h3>
      <p className="muted">
        {[entry.email, entry.vehicle, `Party of ${String(entry.partySize)}`]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {entry.users.map((user) => (
        <div key={user.id} className="row">
          <span>{`${user.email ?? 'No email address'} (${user.via === 'email' ? 'same address' : 'linked by hand'})`}</span>
          {user.via === 'administrator' ? (
            <ConfirmButton
              label="Unlink"
              disabled={busy}
              onConfirm={() => {
                run(() =>
                  call(
                    'DELETE',
                    `/admin/registrations/${String(entry.id)}/links/${encodeURIComponent(user.id)}`,
                  ).then(onChange),
                );
              }}
            />
          ) : null}
        </div>
      ))}
      <Failure message={problem} />
    </li>
  );
};

export const Registrations = () => {
  const account = useAccount();
  const waiting = useWaiting();
  const { data, error, reload } = useResource('admin-registrations', () =>
    call<RegistrationDetails[]>('GET', '/admin/registrations'),
  );
  const [search, setSearch] = useState('');

  // Importing someone's registration can also answer their request.
  const changed = () => {
    waiting.reload();
    reload();
  };

  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const wanted = search.trim().toLowerCase();
  const found = data.filter(({ name, email, vehicle }) =>
    `${name} ${email} ${vehicle}`.toLowerCase().includes(wanted),
  );

  return (
    <>
      {account.data ? (
        <Import year={account.data.year} onDone={changed} />
      ) : null}
      <h2>{`Registrations (${String(found.length)})`}</h2>
      <label>
        Search
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </label>
      {found.length === 0 ? (
        <p>{data.length === 0 ? 'None imported yet.' : 'No match.'}</p>
      ) : null}
      <ul className="cards">
        {found.map((entry) => (
          <Registration key={entry.id} entry={entry} onChange={changed} />
        ))}
      </ul>
    </>
  );
};
