import { Link, Outlet, useMatchRoute } from '@tanstack/react-router';
import { ORGANIZER_TOOLS } from '../../organizerTools';
import { useAccount } from '../../useAccount';
import { AccountButton, Menu } from '../Menu';
import { Problem, Waiting } from '../ui';
import styles from './Layout.module.css';

/** The organizer's pages, without the map. The server checks every request again. */
export const Layout = () => {
  const { data: account, error, reload } = useAccount();
  const matches = useMatchRoute();
  const tool = ORGANIZER_TOOLS.find(({ to }) => matches({ to }));
  const permissions = account?.permissions ?? [];
  const permitted = tool
    ? permissions.includes(tool.needs)
    : permissions.length > 0;

  return (
    <div className={styles.page}>
      <header className="heading">
        <Menu />
        <h1>{tool?.label ?? 'Organizers'}</h1>
        <Link to="/" role="button">
          Map
        </Link>
        <AccountButton />
      </header>
      <main>
        {account === undefined ? (
          error ? (
            <Problem error={error} onRetry={reload} />
          ) : (
            <Waiting />
          )
        ) : permitted ? (
          <Outlet />
        ) : (
          <div className="stack">
            <p>
              {account
                ? 'Your account has no role for this. Ask an administrator.'
                : 'Sign in with an administrator or moderator account.'}
            </p>
            <a href="/account" role="button">
              {account ? 'Your account' : 'Sign in'}
            </a>
          </div>
        )}
      </main>
    </div>
  );
};
