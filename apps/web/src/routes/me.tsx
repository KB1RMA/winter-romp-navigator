import { createFileRoute } from '@tanstack/react-router';
import { useAccount } from '../useAccount';
import { ButtonAnchor, Muted, Panel, Problem, Waiting } from '../components/ui';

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
        <ButtonAnchor href="/account">Sign in</ButtonAnchor>
      ) : (
        <>
          <p>{account.email ?? 'No email address'}</p>
          {account.registrations.map((registration) => (
            <Muted key={registration.id}>
              {`${String(registration.year)}: ${registration.name}, ${registration.vehicle}, party of ${String(registration.partySize)}`}
            </Muted>
          ))}
          {account.access.allowed ? null : (
            <>
              <p>
                {account.request
                  ? "Your account is waiting for the organizers' approval."
                  : 'Tell the organizers who you are. They approve every account.'}
              </p>
              <ButtonAnchor href="/account">
                {account.request ? 'See your request' : 'Ask for access'}
              </ButtonAnchor>
            </>
          )}
          <ButtonAnchor href="/account">
            Sign out or delete account
          </ButtonAnchor>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/me')({ component: Me });
