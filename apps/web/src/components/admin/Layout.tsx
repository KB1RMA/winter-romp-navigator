import type { Permission } from '@romp/shared';
import { Link, Outlet } from '@tanstack/react-router';
import { useAccount } from '../../useAccount';
import { useWaiting } from '../../waiting';
import { Problem, Waiting } from '../ui';

const TABS = [
  { to: '/admin', label: 'Groups', needs: 'moderate' },
  { to: '/admin/reports', label: 'Reports', needs: 'moderate' },
  { to: '/admin/news', label: 'News', needs: 'announce' },
  { to: '/admin/people', label: 'People', needs: 'people' },
  { to: '/admin/users', label: 'Users', needs: 'people' },
] as const satisfies { to: string; label: string; needs: Permission }[];

/** The moderation pages, without the map. The server checks every request again. */
export const Layout = () => {
  const { data: account, error, reload } = useAccount();
  const permissions = account?.permissions ?? [];
  const tabs = TABS.filter(({ needs }) => permissions.includes(needs));
  const { count } = useWaiting();

  return (
    <div className="page">
      <header className="heading">
        <h1>Moderation</h1>
        <Link to="/" role="button">
          Map
        </Link>
      </header>
      {account === undefined ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : tabs.length === 0 ? (
        <div className="stack">
          <p>
            {account
              ? 'Your account has no moderation role. Ask an administrator.'
              : 'Sign in with an administrator or moderator account.'}
          </p>
          <a href="/account" role="button">
            {account ? 'Your account' : 'Sign in'}
          </a>
        </div>
      ) : (
        <>
          <nav className="tabs">
            {tabs.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                activeProps={{ 'aria-pressed': true }}
                role="button"
              >
                {label}
                {to === '/admin/people' && count > 0 ? (
                  <span className="badge">{count}</span>
                ) : null}
              </Link>
            ))}
          </nav>
          <Outlet />
        </>
      )}
    </div>
  );
};
