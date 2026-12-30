import { createFileRoute, Link } from '@tanstack/react-router';
import { obstacleName } from '@/model/obstacles';
import { describeReport } from '@/model/reports';
import { useMapData } from '../mapData';
import { Panel, Problem, Waiting } from '../components/ui';
import { useReports } from '../useReports';
import { useNow } from '../useResource';

const Conditions = () => {
  const now = useNow();
  const { network } = useMapData();
  const { obstacles, error, reload } = useReports();
  const reported = obstacles
    ?.flatMap((obstacle) =>
      obstacle.reports[0] ? [{ obstacle, latest: obstacle.reports[0] }] : [],
    )
    .sort((a, b) => b.latest.at - a.latest.at);

  return (
    <Panel title="Trail conditions">
      {!reported ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : (
        <>
          {reported.length === 0 ? <p>Nothing has been reported.</p> : null}
          <ul className="list">
            {reported.map(({ obstacle, latest }) => (
              <li key={obstacle.id}>
                <Link to="/places/$placeId" params={{ placeId: obstacle.id }}>
                  <b>{obstacleName(network, obstacle)}</b>
                  <span className="muted">{describeReport(latest, now)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="muted">
            To report a place with no reports yet, choose its trail under
            Trails.
          </p>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/reports')({ component: Conditions });
