import type { Account } from '@romp/shared';
import { createFileRoute } from '@tanstack/react-router';
import { call } from '../api';
import { Failure, Panel, Problem, Waiting } from '../components/ui';
import { useAccount } from '../useAccount';
import { useAction } from '../useResource';

const Ask = ({ account, onSent }: { account: Account; onSent: () => void }) => {
  const { busy, problem, run } = useAction();
  const { request } = account;
  if (request && request.status !== 'pending')
    return <p>{`Your request to join was ${request.status}.`}</p>;

  return (
    <form
      className="stack card"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const body = {
          name: fields.get('name'),
          message: fields.get('message'),
        };
        run(() =>
          call('PUT', '/account/access-request', { body }).then(onSent),
        );
      }}
    >
      <h3>{request ? 'Your request is waiting' : 'Ask to join'}</h3>
      <label>
        Your name
        <input
          name="name"
          defaultValue={request?.name}
          maxLength={80}
          required
        />
      </label>
      <label>
        Message (optional)
        <textarea
          name="message"
          defaultValue={request?.message}
          maxLength={300}
          rows={3}
        />
      </label>
      <button type="submit" disabled={busy}>
        {request ? 'Update' : 'Send'}
      </button>
      <Failure message={problem} />
    </form>
  );
};

const Me = () => {
  const { data: account, error, reload } = useAccount();

  return (
    <Panel title="Account">
      {account === undefined ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : account === null ? (
        <a href="/account" role="button">
          Sign in
        </a>
      ) : (
        <>
          <p>{account.email ?? 'No email address'}</p>
          {account.registrations.map((registration) => (
            <p key={registration.id} className="muted">
              {`${String(registration.year)}: ${registration.name}, ${registration.vehicle}, party of ${String(registration.partySize)}`}
            </p>
          ))}
          {account.access.allowed ? null : (
            <>
              <p>Your account is waiting for the organizers&apos; approval.</p>
              <Ask account={account} onSent={reload} />
            </>
          )}
          <a href="/account" role="button">
            Sign out or delete account
          </a>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/me')({ component: Me });
