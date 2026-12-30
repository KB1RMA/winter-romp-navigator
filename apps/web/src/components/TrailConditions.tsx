import { Link } from '@tanstack/react-router';
import { trailsAt } from '@/model/alongTrail';
import { obstacleName } from '@/model/obstacles';
import { describeReport } from '@/model/reports';
import { useMapData } from '../mapData';
import { useReports } from '../useReports';
import { useNow } from '../useResource';
import { Problem, Waiting } from './ui';

/** The obstacles on one trail, each with its latest report. */
export const TrailConditions = ({ trailId }: { trailId: string }) => {
  const now = useNow();
  const { network } = useMapData();
  const { obstacles, error, reload } = useReports();
  if (!obstacles)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const here = obstacles.filter(({ point }) =>
    trailsAt(network, point, 30).some(({ id }) => id === trailId),
  );

  return (
    <>
      <h3>What people reported</h3>
      {here.length === 0 ? (
        <p className="muted">No places to report on here.</p>
      ) : null}
      <ul className="list">
        {here.map((obstacle) => (
          <li key={obstacle.id}>
            <Link to="/places/$placeId" params={{ placeId: obstacle.id }}>
              <b>{obstacleName(network, obstacle)}</b>
              <span className="muted">
                {obstacle.reports[0]
                  ? describeReport(obstacle.reports[0], now)
                  : 'No reports'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
};
