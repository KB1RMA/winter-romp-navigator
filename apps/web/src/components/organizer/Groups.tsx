import type { AdminGroup, OrganizerStats } from '@romp/shared';
import { reportAge } from '@/model/reports';
import { call } from '../../api';
import { useAction, useNow, useResource } from '../../useResource';
import {
  Button,
  Card,
  Cards,
  ConfirmButton,
  Failure,
  Muted,
  Problem,
  Row,
  SimulatedMark,
  Waiting,
  Warning,
} from '../ui';

const REFRESH_MS = 30_000;

type Listed = { groups: AdminGroup[]; onChange: () => void };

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
    <Card tone={group.simulated ? 'simulated' : undefined}>
      {group.simulated ? <SimulatedMark /> : null}
      <h3>{group.name}</h3>
      <Muted>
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
      </Muted>
      {group.removed ? (
        <Warning>Hidden from people outside it</Warning>
      ) : group.flags > 0 ? (
        <Warning>{`Flagged ${String(group.flags)} times`}</Warning>
      ) : null}
      {group.simulated || group.removed ? null : (
        <Row>
          {group.flags > 0 ? (
            <Button
              disabled={busy}
              onClick={() => {
                run(() => call('POST', `${path}/keep`).then(onChange));
              }}
            >
              Keep it visible
            </Button>
          ) : null}
          <ConfirmButton
            label="Hide for good"
            disabled={busy}
            onConfirm={() => {
              run(() => call('DELETE', path).then(onChange));
            }}
          />
        </Row>
      )}
      <Failure message={problem} />
    </Card>
  );
};

const Groups = ({ groups, onChange }: Listed) => {
  const now = useNow();

  return (
    <Cards>
      {groups.map((group) => (
        <Group key={group.id} group={group} now={now} onChange={onChange} />
      ))}
    </Cards>
  );
};

const getGroups = () => call<AdminGroup[]>('GET', '/organizer/groups');

/** Those someone flagged, and those already hidden. */
export const FlaggedGroups = () => {
  const { data, error, reload } = useResource(
    'admin-groups',
    getGroups,
    REFRESH_MS,
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const flagged = data
    .filter(({ flags, removed }) => flags > 0 || removed)
    .sort((a, b) => b.flags - a.flags);

  return (
    <>
      {error ? <Failure message="Can't update right now." /> : null}
      {flagged.length === 0 ? <p>Nothing to review.</p> : null}
      <Groups groups={flagged} onChange={reload} />
    </>
  );
};

/** How many trucks are out, and every current group. */
export const Trucks = () => {
  const { data, error, reload } = useResource(
    'admin-trucks',
    () =>
      Promise.all([
        getGroups(),
        call<OrganizerStats>('GET', '/organizer/stats'),
      ]),
    REFRESH_MS,
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const [groups, stats] = data;

  return (
    <>
      {error ? <Failure message="Can't update right now." /> : null}
      <p>
        <b>{`Trucks on the trails: ${String(stats.trucksOnTrails)}`}</b>
        {` · ${String(stats.trucksSharing)} sharing in the last 15 minutes. The real number may be higher.`}
      </p>
      <Muted>Members, positions and group codes stay with the group.</Muted>
      <h2>Groups</h2>
      {groups.length === 0 ? <p>No groups right now.</p> : null}
      <Groups groups={groups} onChange={reload} />
    </>
  );
};
