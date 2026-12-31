import { createFileRoute, Link } from '@tanstack/react-router';
import { obstacleName } from '@/model/obstacles';
import { describeReport } from '@/model/reports';
import { useMapData } from '../mapData';
import { useReports } from '../useReports';
import { useNow } from '../useResource';
import { LinkList, Muted, Panel, Problem, Waiting } from '../components/ui';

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
          <LinkList>
            {reported.map(({ obstacle, latest }) => (
              <li key={obstacle.id}>
                <Link to="/places/$placeId" params={{ placeId: obstacle.id }}>
                  <b>{obstacleName(network, obstacle)}</b>
                  <Muted as="span">{describeReport(latest, now)}</Muted>
                </Link>
              </li>
            ))}
          </LinkList>
          <Muted>
            To report a place with no reports yet, choose its trail under
            Trails.
          </Muted>
        </>
      )}
    </Panel>
  );
};

export const Route = createFileRoute('/reports')({ component: Conditions });
