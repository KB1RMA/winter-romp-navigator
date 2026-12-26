import type { NewReport } from '@romp/shared';
import { useState } from 'react';
import {
  mapWarnings,
  type Obstacle,
  type ObstacleReport,
  obstacleName,
  toReported,
} from '@/model/obstacles';
import {
  conditions,
  describeConfirmations,
  describeReport,
  freshness,
} from '@/model/reports';
import { trailNetwork } from '@/model/trailNetwork';
import { call } from '../api';
import { addTo, listOf } from '../mine';
import { shrinkPhoto } from '../photos';
import { useReports } from '../useReports';
import { useAction, useNow } from '../useResource';
import { Photo } from './Photo';
import { ConfirmButton, Failure, Panel, Problem, Waiting } from './ui';

const Entry = ({
  report,
  now,
  onChange,
}: {
  report: ObstacleReport;
  now: number;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const path = `/reports/${report.id}`;
  const mine = listOf('romp.myReports').includes(report.id);
  // Whoever flags a report stops seeing its words and photo at once.
  const hidden = report.flagged || listOf('romp.flagged').includes(report.id);

  const react = (kind: 'flag' | 'block') => {
    run(async () => {
      await call('PUT', `${path}/${kind}`);
      addTo('romp.flagged', report.id);
      onChange();
    });
  };

  const confirmations = describeConfirmations(report, now);

  return (
    <li className={freshness(report, now) === 'old' ? 'card stale' : 'card'}>
      <b>{describeReport(report, now)}</b>
      {confirmations ? <p className="muted">{confirmations}</p> : null}
      {hidden ? (
        <p className="muted">Its note and photo are hidden until reviewed.</p>
      ) : (
        <>
          {report.note ? <p>{report.note}</p> : null}
          {report.photo ? <Photo path={`${path}/photo`} /> : null}
        </>
      )}
      <div className="row">
        {mine ? (
          <ConfirmButton
            label="Delete"
            disabled={busy}
            onConfirm={() => {
              run(() => call('DELETE', path).then(onChange));
            }}
          />
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                run(async () => {
                  await call('PUT', `${path}/confirmation`, {
                    body: { at: Date.now() },
                  });
                  onChange();
                });
              }}
            >
              Still like this
            </button>
            <ConfirmButton
              label="Flag"
              disabled={busy || hidden}
              onConfirm={() => {
                react('flag');
              }}
            />
            <ConfirmButton
              label="Block author"
              disabled={busy}
              onConfirm={() => {
                react('block');
              }}
            />
          </>
        )}
      </div>
      <Failure message={problem} />
    </li>
  );
};

/** How long ago they saw it, so an old sighting never passes for a new one. */
const WHEN = [
  { minutes: 0, label: 'Just now' },
  { minutes: 60, label: 'About an hour ago' },
  { minutes: 180, label: 'About 3 hours ago' },
  { minutes: 360, label: '6 hours ago or more' },
];

const Add = ({
  obstacle,
  photos,
  onSent,
}: {
  obstacle: Obstacle;
  photos: boolean;
  onSent: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const [sent, setSent] = useState(0);

  return (
    <form
      key={sent}
      className="stack card"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const note = fields.get('note');
        const photo = fields.get('photo');
        const id = crypto.randomUUID();
        run(async () => {
          // Checked first, so a bad picture does not leave a report behind without it.
          const picture =
            photo instanceof File && photo.size > 0
              ? await shrinkPhoto(photo)
              : null;
          const body = {
            obstacle: toReported(obstacle),
            condition: fields.get('condition') as NewReport['condition'],
            note: typeof note === 'string' ? note : '',
            at: Date.now() - Number(fields.get('when')) * 60_000,
          };
          await call('PUT', `/reports/${id}`, { body });
          addTo('romp.myReports', id);
          onSent();
          if (picture)
            await call('PUT', `/reports/${id}/photo`, { file: picture });
          setSent((count) => count + 1);
          onSent();
        });
      }}
    >
      <h3>Report what you saw</h3>
      <label>
        What it was like
        <select name="condition" required defaultValue="">
          <option value="" disabled>
            Choose one
          </option>
          {conditions.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        When you saw it
        <select name="when">
          {WHEN.map(({ minutes, label }) => (
            <option key={minutes} value={minutes}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Note (optional)
        <textarea name="note" maxLength={300} rows={3} />
      </label>
      {photos ? (
        <label>
          Photo (optional)
          <input name="photo" type="file" accept="image/*" />
        </label>
      ) : null}
      <p className="muted">
        Attendees see this, with no name. It shows that someone was here at that
        time.
      </p>
      <button type="submit" disabled={busy}>
        Send
      </button>
      <Failure message={problem} />
    </form>
  );
};

export const Place = ({ id }: { id: string }) => {
  const now = useNow();
  const { obstacles, points, photos, error, reload } = useReports();
  // A place left off the obstacles, such as a parking area, can still be reported on.
  const obstacle =
    obstacles?.find((candidate) => candidate.id === id) ??
    points?.find((candidate) => candidate.id === id);

  return (
    <Panel
      title={
        obstacle ? obstacleName(trailNetwork, obstacle) : 'Trail conditions'
      }
    >
      {!obstacles ? (
        error ? (
          <Problem error={error} onRetry={reload} />
        ) : (
          <Waiting />
        )
      ) : !obstacle ? (
        <p>Nothing has been reported here lately.</p>
      ) : (
        <>
          {mapWarnings(trailNetwork, obstacle.point).map((warning) => (
            <p key={warning} className="warning">
              {warning}
            </p>
          ))}
          <p className="muted">
            Each report is one person&apos;s opinion. It never means a trail is
            open or safe.
          </p>
          <ul className="cards">
            {obstacle.reports.map((report) => (
              <Entry
                key={report.id}
                report={report}
                now={now}
                onChange={reload}
              />
            ))}
          </ul>
          <Add obstacle={obstacle} photos={photos} onSent={reload} />
        </>
      )}
    </Panel>
  );
};
