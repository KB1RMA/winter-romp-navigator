import {
  isWaiting,
  type PendingUser,
  type RegistrationDetails,
} from '@romp/shared';
import { useState } from 'react';
import { attendance } from '@/model/people';
import { call } from '../../api';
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

export const Requests = () => {
  const waiting = useWaiting();
  const {
    data: registrations,
    error,
    reload,
  } = useResource('admin-registrations', () =>
    call<RegistrationDetails[]>('GET', '/admin/registrations'),
  );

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
  // Kept apart: there is nothing to go by until they send their profile.
  const unfinished = waiting.requests.filter(
    (request) => request.status === 'pending' && !isWaiting(request),
  );
  const answered = waiting.requests.filter(
    ({ status }) => status !== 'pending',
  );
  // Who an email linked to: shown first, and not repeated in the lists below.
  const linked = new URLSearchParams(window.location.search).get('who');
  const asked = waiting.requests.find(({ userId }) => userId === linked);
  const listed = (requests: PendingUser[]) =>
    requests.filter((request) => request !== asked).map(card);
  const pending = waiting.requests.filter(
    (request) => isWaiting(request) && request !== asked,
  );
  const card = (request: PendingUser) => (
    <Request
      key={request.userId}
      request={request}
      registrations={registrations}
      onChange={changed}
    />
  );

  return (
    <>
      {asked ? (
        <>
          <h2>From your email</h2>
          <ul className="cards">{card(asked)}</ul>
        </>
      ) : null}
      <h2>{`${asked ? 'Others waiting' : 'Waiting for approval'} (${String(pending.length)})`}</h2>
      <AllowNotices />
      {pending.length === 0 ? (
        <p>{asked ? 'Nobody else is waiting.' : 'Nobody is waiting.'}</p>
      ) : null}
      <ul className="cards">{listed(pending)}</ul>
      {unfinished.length > 0 ? (
        <details>
          <summary>{`Have an account, but have not asked to join (${String(unfinished.length)})`}</summary>
          <ul className="cards">{listed(unfinished)}</ul>
        </details>
      ) : null}
      {answered.length > 0 ? (
        <>
          <h2>Answered</h2>
          <ul className="cards">{listed(answered)}</ul>
        </>
      ) : null}
    </>
  );
};
