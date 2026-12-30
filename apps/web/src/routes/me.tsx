import { createFileRoute } from '@tanstack/react-router';
import { Panel, Problem, Waiting } from '../components/ui';
import { useAccount } from '../useAccount';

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
              <p>
                {account.request
                  ? "Your account is waiting for the organizers' approval."
                  : 'Tell the organizers who you are. They approve every account.'}
              </p>
              <a href="/account" role="button">
                {account.request ? 'See your request' : 'Ask for access'}
              </a>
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
