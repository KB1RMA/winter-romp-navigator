import type { GroupState, Membership, PublishedGroup } from '@romp/shared';
import { useEffect, useState } from 'react';
import { formatAge } from '@/model/geo';
import { describeRadio } from '@/model/radio';
import { ApiError, call } from '../api';
import { type Joined, joinedGroup, saveJoinedGroup } from '../stored';
import { useAction, useNow, useResource } from '../useResource';
import { type Mark, useViewState } from '../viewState';
import { ConfirmButton, Failure, Panel, Problem, Waiting } from './ui';

/** As the app's maps: a position this old is grayed. */
const STALE_MS = 5 * 60_000;
const POLL_MS = 10_000;

const toneOf = (at: number, now: number, simulated: boolean): Mark['tone'] =>
  simulated ? 'simulated' : now - at > STALE_MS ? 'old' : 'live';

/** Puts marks on the map for as long as this view is open. */
const useMarks = (marks: Mark[]) => {
  const { showMarks } = useViewState();
  const wanted = JSON.stringify(marks);

  useEffect(() => {
    showMarks(JSON.parse(wanted) as Mark[]);

    return () => {
      showMarks([]);
    };
  }, [wanted, showMarks]);
};

const bearer = ({ token }: Joined) => ({ Authorization: `Bearer ${token}` });

const Mine = ({ joined, onLeft }: { joined: Joined; onLeft: () => void }) => {
  const now = useNow();
  const { busy, problem, run } = useAction();
  const path = `/groups/${joined.code}`;
  const { data, error, reload } = useResource(
    `group-${joined.code}`,
    () => call<GroupState>('GET', path, { headers: bearer(joined) }),
    POLL_MS,
  );
  // The group ended, or someone removed this browser from it.
  const gone = error instanceof ApiError && [401, 404].includes(error.status);

  useMarks(
    gone
      ? []
      : (data?.members ?? []).flatMap(({ id, name, position, simulated }) =>
          position
            ? [
                {
                  id,
                  lat: position.lat,
                  lon: position.lon,
                  label: `${simulated ? 'Simulated: ' : ''}${name} · ${formatAge(position.at, now)}`,
                  tone: toneOf(position.at, now, simulated),
                },
              ]
            : [],
        ),
  );

  const forget = () => {
    saveJoinedGroup(null);
    onLeft();
  };

  if (gone)
    return (
      <div className="stack">
        <p>You are no longer in that group.</p>
        <button type="button" onClick={forget}>
          OK
        </button>
      </div>
    );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;

  return (
    <>
      <h3>{data.name}</h3>
      {error ? (
        <Failure message="Can't update right now. Check each position's age." />
      ) : null}
      {data.radio ? <p>{describeRadio(data.radio)}</p> : null}
      <ul className="cards">
        {data.members.map((member) => (
          <li key={member.id} className="card">
            {member.simulated ? <b className="mark">Simulated</b> : null}
            <b>{[member.name, member.truck].filter(Boolean).join(' · ')}</b>
            <span className="muted">
              {member.position
                ? `Position ${formatAge(member.position.at, now)}`
                : 'Not sharing'}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted">
        This browser shows the group. It does not share your location.
      </p>
      <ConfirmButton
        label="Leave group"
        disabled={busy}
        onConfirm={() => {
          run(() =>
            call('DELETE', `${path}/members/me`, {
              headers: bearer(joined),
            }).then(forget),
          );
        }}
      />
      <Failure message={problem} />
    </>
  );
};

const Join = ({ onJoined }: { onJoined: (joined: Joined) => void }) => {
  const { busy, problem, run } = useAction();

  return (
    <form
      className="stack card"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const value = fields.get('code');
        const code =
          typeof value === 'string' ? value.trim().toUpperCase() : '';
        run(async () => {
          const { token } = await call<Membership>(
            'POST',
            `/groups/${encodeURIComponent(code)}/members`,
            { body: { name: fields.get('name') } },
          );
          saveJoinedGroup({ code, token });
          onJoined({ code, token });
        });
      }}
    >
      <h3>Watch your group</h3>
      <label>
        Group code
        <input
          name="code"
          maxLength={6}
          autoCapitalize="characters"
          autoCorrect="off"
          required
        />
      </label>
      <label>
        Your name, as the group sees it
        <input name="name" maxLength={40} required />
      </label>
      <button type="submit" disabled={busy}>
        Join
      </button>
      <Failure message={problem} />
    </form>
  );
};

const Published = ({ showOnMap }: { showOnMap: boolean }) => {
  const now = useNow();
  const { busy, problem, run } = useAction();
  const { data, error, reload } = useResource(
    'published-groups',
    () => call<PublishedGroup[]>('GET', '/event/groups'),
    15_000,
  );

  useMarks(
    showOnMap
      ? (data ?? []).map(({ id, lat, lon, name, at, simulated }) => ({
          id,
          lat,
          lon,
          label: `${simulated ? 'Simulated: ' : ''}${name} · ${formatAge(at, now)}`,
          tone: toneOf(at, now, simulated),
        }))
      : [],
  );

  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;

  return (
    <>
      <h3>Published groups</h3>
      {error ? (
        <Failure message="Can't update right now. Check each position's age." />
      ) : null}
      {data.length === 0 ? <p>No group is showing where it is.</p> : null}
      <ul className="cards">
        {data.map((group) => (
          <li key={group.id} className="card">
            {group.simulated ? <b className="mark">Simulated</b> : null}
            <b>{[group.name, group.tag].filter(Boolean).join(' · ')}</b>
            <span className="muted">{`${String(group.trucks)} ${group.trucks === 1 ? 'truck' : 'trucks'} · ${formatAge(group.at, now)}`}</span>
            {group.simulated ? null : (
              <ConfirmButton
                label="Flag name"
                disabled={busy}
                onConfirm={() => {
                  run(() =>
                    call(
                      'POST',
                      `/event/groups/${encodeURIComponent(group.id)}/flag`,
                    ).then(reload),
                  );
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <Failure message={problem} />
    </>
  );
};

export const Groups = () => {
  const [joined, setJoined] = useState(joinedGroup);

  return (
    <Panel title="Groups">
      {joined ? (
        <Mine
          joined={joined}
          onLeft={() => {
            setJoined(null);
          }}
        />
      ) : (
        <Join onJoined={setJoined} />
      )}
      {/* The map shows one set at a time: your group's trucks once you are in one. */}
      <Published showOnMap={!joined} />
    </Panel>
  );
};
