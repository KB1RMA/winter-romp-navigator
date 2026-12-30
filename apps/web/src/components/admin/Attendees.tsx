import {
  type ImportSummary,
  isWaiting,
  type PendingUser,
  type RegistrationDetails,
  type RegistrationEntry,
} from '@romp/shared';
import { useState } from 'react';
import { readRegistrations } from '../../../../api/scripts/registrations-csv';
import { attendance } from '@/model/people';
import { call } from '../../api';
import { useAccount } from '../../useAccount';
import { useAction, useResource } from '../../useResource';
import { useWaiting } from '../../waiting';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const Request = ({
  request,
  registrations,
  onChange,
}: {
  request: PendingUser;
  registrations: RegistrationDetails[];
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const [registration, setRegistration] = useState('');
  const path = `/admin/access-requests/${encodeURIComponent(request.userId)}`;

  return (
    <li className="card">
      <h3>{request.name || (request.email ?? 'No email address')}</h3>
      <p className="muted">
        {[request.email ?? 'No email address', request.status].join(' · ')}
      </p>
      {[attendance(request), request.vehicle]
        .filter((line) => line)
        .map((line) => (
          <p key={line}>{line}</p>
        ))}
      {request.message ? <p>{request.message}</p> : null}
      {request.status === 'approved' ? null : (
        <label>
          Link to a registration
          <select
            value={registration}
            onChange={(event) => {
              setRegistration(event.target.value);
            }}
          >
            <option value="">None: I vouch for them</option>
            {registrations.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {`${entry.name} · ${entry.vehicle}`}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row">
        {request.status === 'approved' ? null : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const body = registration
                ? { registrationId: Number(registration) }
                : {};
              run(() =>
                call('POST', `${path}/approve`, { body }).then(onChange),
              );
            }}
          >
            Approve
          </button>
        )}
        {request.status === 'declined' ? null : (
          <ConfirmButton
            label="Decline"
            disabled={busy}
            onConfirm={() => {
              run(() => call('POST', `${path}/decline`).then(onChange));
            }}
          />
        )}
      </div>
      <Failure message={problem} />
    </li>
  );
};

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

/** Asked for from a press, which browsers insist on. */
const AllowNotices = () => {
  const [permission, setPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'denied',
  );

  return permission === 'default' ? (
    <button
      type="button"
      onClick={() => {
        void Notification.requestPermission().then(setPermission);
      }}
    >
      Notify me while this site is open
    </button>
  ) : null;
};

export const Attendees = () => {
  const account = useAccount();
  const waiting = useWaiting();
  const {
    data: registrations,
    error,
    reload,
  } = useResource('admin-registrations', () =>
    call<RegistrationDetails[]>('GET', '/admin/registrations'),
  );
  const [search, setSearch] = useState('');

  const changed = () => {
    waiting.reload();
    reload();
  };

  if (!registrations || !waiting.requests)
    return (error ?? waiting.error) ? (
      <Problem error={error ?? waiting.error} onRetry={changed} />
    ) : (
      <Waiting />
    );
  const pending = waiting.requests.filter(isWaiting);
  // Kept apart: there is nothing to go by until they send their profile.
  const unfinished = waiting.requests.filter(
    (request) => request.status === 'pending' && !isWaiting(request),
  );
  const answered = waiting.requests.filter(
    ({ status }) => status !== 'pending',
  );
  const card = (request: PendingUser) => (
    <Request
      key={request.userId}
      request={request}
      registrations={registrations}
      onChange={changed}
    />
  );
  const wanted = search.trim().toLowerCase();
  const found = registrations.filter(({ name, email, vehicle }) =>
    `${name} ${email} ${vehicle}`.toLowerCase().includes(wanted),
  );

  return (
    <>
      <h2>{`Waiting for approval (${String(pending.length)})`}</h2>
      <AllowNotices />
      {pending.length === 0 ? <p>Nobody is waiting.</p> : null}
      <ul className="cards">{pending.map(card)}</ul>
      {unfinished.length > 0 ? (
        <details>
          <summary>{`Have an account, but have not asked to join (${String(unfinished.length)})`}</summary>
          <ul className="cards">{unfinished.map(card)}</ul>
        </details>
      ) : null}
      {answered.length > 0 ? (
        <>
          <h2>Answered</h2>
          <ul className="cards">{answered.map(card)}</ul>
        </>
      ) : null}
      <h2>{`Registrations (${String(registrations.length)})`}</h2>
      {account.data ? (
        <Import year={account.data.year} onDone={changed} />
      ) : null}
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
      <ul className="cards">
        {found.map((entry) => (
          <Registration key={entry.id} entry={entry} onChange={changed} />
        ))}
      </ul>
    </>
  );
};
