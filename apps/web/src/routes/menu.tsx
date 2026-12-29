import { createFileRoute, Link } from '@tanstack/react-router';
import { Panel } from '../components/ui';
import { useAccount } from '../useAccount';
import { useWaiting } from '../waiting';

const Menu = () => {
  const account = useAccount().data;
  const { count } = useWaiting();

  return (
    <Panel title="Menu">
      <nav className="stack">
        <Link to="/trails" role="button">
          Trails
        </Link>
        <Link to="/reports" role="button">
          Trail conditions
        </Link>
        <Link to="/news" role="button">
          News
        </Link>
        <Link to="/groups" role="button">
          Groups
        </Link>
        <Link to="/me" role="button">
          Account
        </Link>
        {account?.roles?.length ? (
          <Link to="/admin" role="button">
            Moderation
            {count > 0 ? <span className="badge">{count}</span> : null}
          </Link>
        ) : null}
      </nav>
    </Panel>
  );
};

export const Route = createFileRoute('/menu')({ component: Menu });
