import type { AdminGroup, OrganizerStats } from '@romp/shared';
import { reportAge } from '@/model/reports';
import { call } from '../../api';
import { useAction, useNow, useResource } from '../../useResource';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const Group = ({
  group,
  now,
  onChange,
}: {
  group: AdminGroup;
  now: number;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const path = `/organizer/groups/${encodeURIComponent(group.id)}`;

  return (
    <li className={group.simulated ? 'card simulated' : 'card'}>
      {group.simulated ? <b className="mark">Simulated</b> : null}
      <h3>{group.name}</h3>
      <p className="muted">
        {[
          group.tag,
          group.published ? 'Published' : 'Not published',
          `${String(group.sharing)} sharing, ${String(group.onTrails)} on the trails`,
          group.at === null
            ? null
            : `Last position ${reportAge(group.at, now)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {group.removed ? (
        <p className="warning">Hidden from people outside it</p>
      ) : group.flags > 0 ? (
        <p className="warning">{`Flagged ${String(group.flags)} times`}</p>
      ) : null}
      {group.simulated || group.removed ? null : (
        <div className="row">
          {group.flags > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                run(() => call('POST', `${path}/keep`).then(onChange));
              }}
            >
              Keep it visible
            </button>
          ) : null}
          <ConfirmButton
            label="Hide for good"
            disabled={busy}
            onConfirm={() => {
              run(() => call('DELETE', path).then(onChange));
            }}
          />
        </div>
      )}
      <Failure message={problem} />
    </li>
  );
};

export const Groups = () => {
  const now = useNow();
  const { data, error, reload } = useResource(
    'admin-groups',
    () =>
      Promise.all([
        call<AdminGroup[]>('GET', '/organizer/groups'),
        call<OrganizerStats>('GET', '/organizer/stats'),
      ]),
    30_000,
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const [groups, stats] = data;
  const flaggedFirst = [...groups].sort((a, b) => b.flags - a.flags);

  return (
    <>
      {error ? <Failure message="Can't update right now." /> : null}
      <p>
        <b>{`Trucks on the trails: ${String(stats.trucksOnTrails)}`}</b>
        {` · ${String(stats.trucksSharing)} sharing in the last 15 minutes. The real number may be higher.`}
      </p>
      <p className="muted">
        Members, positions and group codes stay with the group.
      </p>
      {groups.length === 0 ? <p>No groups right now.</p> : null}
      <ul className="cards">
        {flaggedFirst.map((group) => (
          <Group key={group.id} group={group} now={now} onChange={reload} />
        ))}
      </ul>
    </>
  );
};
