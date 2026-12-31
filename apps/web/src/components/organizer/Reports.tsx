import type { FlaggedReport } from '@romp/shared';
import { Suspense } from 'react';
import { conditionLabel, reportAge } from '@/model/reports';
import { call } from '../../api';
import { usePlaceName } from '../../places';
import { useAction, useNow, useResource } from '../../useResource';
import { Photo } from '../Photo';
import styles from './Reports.module.css';
import {
  Button,
  ButtonLink,
  Card,
  Cards,
  ConfirmButton,
  Failure,
  Muted,
  Problem,
  Row,
  Waiting,
  Warning,
} from '../ui';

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
    <Card>
      <h3>
        {/* Reports can be reviewed before the map arrives, or without it. */}
        <Suspense fallback={known}>
          <Title obstacleId={report.obstacleId} known={known} />
        </Suspense>
      </h3>
      <Muted>{`${conditionLabel(report.condition)} · ${reportAge(report.at, now)}`}</Muted>
      {report.note ? <p>{report.note}</p> : null}
      {report.photo ? <Photo path={`${path}/photo`} /> : null}
      {report.flags > 0 ? (
        <Warning>{`Flagged ${String(report.flags)} times${report.flagged ? '. Its note and photo are hidden.' : ''}`}</Warning>
      ) : null}
      <Row>
        {report.flags > 0 ? (
          <Button
            disabled={busy}
            onClick={() => {
              run(() => call('POST', `${path}/keep`).then(onChange));
            }}
          >
            Keep
          </Button>
        ) : null}
        <ConfirmButton
          label="Remove"
          disabled={busy}
          onConfirm={() => {
            run(() => call('DELETE', path).then(onChange));
          }}
        />
      </Row>
      <Failure message={problem} />
    </Card>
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
        <Warning>Only 500 reports are listed. Flagged ones come first.</Warning>
      ) : null}
      <nav className={styles.choices} aria-label="Which reports">
        <ButtonLink to="/organizer/flagged" activeOptions={EXACT}>
          {`Flagged (${String(data.filter(({ flags }) => flags > 0).length)})`}
        </ButtonLink>
        <ButtonLink
          to="/organizer/flagged"
          search={{ show: 'all' }}
          activeOptions={EXACT}
        >
          {`All (${String(data.length)})`}
        </ButtonLink>
      </nav>
      {shown.length === 0 ? <p>Nothing to review.</p> : null}
      <Cards>
        {shown.map((report) => (
          <Item key={report.id} report={report} now={now} onChange={reload} />
        ))}
      </Cards>
    </>
  );
};
