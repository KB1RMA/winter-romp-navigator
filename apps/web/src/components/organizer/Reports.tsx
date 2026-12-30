import type { FlaggedReport } from '@romp/shared';
import { Link } from '@tanstack/react-router';
import { Suspense } from 'react';
import { conditionLabel, reportAge } from '@/model/reports';
import { call } from '../../api';
import { usePlaceName } from '../../places';
import { useAction, useNow, useResource } from '../../useResource';
import { Photo } from '../Photo';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const Title = ({ obstacleId, known }: { obstacleId: string; known: string }) =>
  usePlaceName(obstacleId) ?? known;

const Item = ({
  report,
  now,
  onChange,
}: {
  report: FlaggedReport;
  now: number;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const path = `/organizer/reports/${report.id}`;
  const known = report.obstacleName || 'Unnamed spot';

  return (
    <li className="card">
      <h3>
        {/* Reports can be reviewed before the map arrives, or without it. */}
        <Suspense fallback={known}>
          <Title obstacleId={report.obstacleId} known={known} />
        </Suspense>
      </h3>
      <p className="muted">{`${conditionLabel(report.condition)} · ${reportAge(report.at, now)}`}</p>
      {report.note ? <p>{report.note}</p> : null}
      {report.photo ? <Photo path={`${path}/photo`} /> : null}
      {report.flags > 0 ? (
        <p className="warning">{`Flagged ${String(report.flags)} times${report.flagged ? '. Its note and photo are hidden.' : ''}`}</p>
      ) : null}
      <div className="row">
        {report.flags > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              run(() => call('POST', `${path}/keep`).then(onChange));
            }}
          >
            Keep
          </button>
        ) : null}
        <ConfirmButton
          label="Remove"
          disabled={busy}
          onConfirm={() => {
            run(() => call('DELETE', path).then(onChange));
          }}
        />
      </div>
      <Failure message={problem} />
    </li>
  );
};

/** The address says which are listed, so either list can be linked to. */
const EXACT = { exact: true };

export const Reports = ({ flaggedOnly }: { flaggedOnly: boolean }) => {
  const now = useNow();
  const { data, error, reload } = useResource(
    'admin-reports',
    () => call<FlaggedReport[]>('GET', '/organizer/reports/all'),
    60_000,
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const newest = [...data].sort((a, b) => b.at - a.at);
  const shown = flaggedOnly ? newest.filter(({ flags }) => flags > 0) : newest;

  return (
    <>
      {error ? <Failure message="Can't update right now." /> : null}
      {data.length >= 500 ? (
        <p className="warning">
          Only 500 reports are listed. Flagged ones come first.
        </p>
      ) : null}
      <nav className="tabs" aria-label="Which reports">
        <Link to="/organizer/flagged" activeOptions={EXACT} role="button">
          {`Flagged (${String(data.filter(({ flags }) => flags > 0).length)})`}
        </Link>
        <Link
          to="/organizer/flagged"
          search={{ show: 'all' }}
          activeOptions={EXACT}
          role="button"
        >
          {`All (${String(data.length)})`}
        </Link>
      </nav>
      {shown.length === 0 ? <p>Nothing to review.</p> : null}
      <ul className="cards">
        {shown.map((report) => (
          <Item key={report.id} report={report} now={now} onChange={reload} />
        ))}
      </ul>
    </>
  );
};
