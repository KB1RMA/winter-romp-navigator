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
import {
  Button,
  Card,
  Cards,
  ConfirmButton,
  Failure,
  Muted,
  Problem,
  Row,
  SelectField,
  Waiting,
} from '../ui';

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
    <Card>
      <h3>{request.name || (request.email ?? 'No email address')}</h3>
      <Muted>
        {[request.email ?? 'No email address', request.status].join(' · ')}
      </Muted>
      {[attendance(request), request.vehicle]
        .filter((line) => line)
        .map((line) => (
          <p key={line}>{line}</p>
        ))}
      {request.message ? <p>{request.message}</p> : null}
      {request.status === 'approved' ? null : (
        <SelectField
          label="Link to a registration"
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
        </SelectField>
      )}
      <Row>
        {request.status === 'approved' ? null : (
          <Button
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
          </Button>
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
      </Row>
      <Failure message={problem} />
    </Card>
  );
};

/** Asked for from a press, which browsers insist on. */
const AllowNotices = () => {
  const [permission, setPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'denied',
  );

  return permission === 'default' ? (
    <Button
      onClick={() => {
        void Notification.requestPermission().then(setPermission);
      }}
    >
      Notify me while this site is open
    </Button>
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
          <Cards>{card(asked)}</Cards>
        </>
      ) : null}
      <h2>{`${asked ? 'Others waiting' : 'Waiting for approval'} (${String(pending.length)})`}</h2>
      <AllowNotices />
      {pending.length === 0 ? (
        <p>{asked ? 'Nobody else is waiting.' : 'Nobody is waiting.'}</p>
      ) : null}
      <Cards>{listed(pending)}</Cards>
      {unfinished.length > 0 ? (
        <details>
          <summary>{`Have an account, but have not asked to join (${String(unfinished.length)})`}</summary>
          <Cards>{listed(unfinished)}</Cards>
        </details>
      ) : null}
      {answered.length > 0 ? (
        <>
          <h2>Answered</h2>
          <Cards>{listed(answered)}</Cards>
        </>
      ) : null}
    </>
  );
};
