import { createFileRoute, Link } from '@tanstack/react-router';
import { Panel } from '../components/ui';
import { useAccount } from '../useAccount';

const Menu = () => {
  const account = useAccount().data;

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
          </Link>
        ) : null}
      </nav>
    </Panel>
  );
};

export const Route = createFileRoute('/menu')({ component: Menu });
