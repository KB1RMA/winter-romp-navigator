import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  type GroupState,
  isRough,
  type Member,
  type Membership,
  type PublishedGroup,
  WatchForm,
} from '@romp/shared';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { showsGroups } from '@/model/mapLayers';
import { describeRadio } from '@/model/radio';
import { describeGroupPosition, describePosition } from '@/model/sharing';
import { ApiError, call } from '../api';
import { useAccount } from '../useAccount';
import { type Joined, joinedGroup, saveJoinedGroup } from '../stored';
import { useAction, useNow, useResource } from '../useResource';
import { type Mark, useViewState } from '../viewState';
import {
  Button,
  ButtonAnchor,
  Card,
  CardForm,
  Cards,
  ConfirmButton,
  Failure,
  Muted,
  Panel,
  Problem,
  SimulatedMark,
  Stack,
  TextField,
  Waiting,
} from './ui';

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
  // Practice members come apart from the group, so they never mix with real ones.
  const practice = useResource(
    `practice-${joined.code}`,
    () =>
      call<Member[]>('GET', `${path}/simulated-members`, {
        headers: bearer(joined),
      }),
    POLL_MS,
  );
  const members = [...(data?.members ?? []), ...(practice.data ?? [])];
  // The group ended, or someone removed this browser from it.
  const gone = error instanceof ApiError && [401, 404].includes(error.status);

  useMarks(
    gone
      ? []
      : members.flatMap(({ id, name, truck, position, simulated }) =>
          position
            ? [
                {
                  id,
                  lat: position.lat,
                  lon: position.lon,
                  label: `${simulated ? 'Simulated: ' : ''}${[name, truck, describePosition(position, now)].filter(Boolean).join(' · ')}`,
                  tone: toneOf(position.at, now, simulated),
                  rough: isRough(position),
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
      <Stack>
        <p>You are no longer in that group.</p>
        <Button onClick={forget}>OK</Button>
      </Stack>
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
      <Cards>
        {members.map((member) => (
          <Card key={member.id}>
            {member.simulated ? <SimulatedMark /> : null}
            <b>{[member.name, member.truck].filter(Boolean).join(' · ')}</b>
            <Muted as="span">
              {member.position
                ? `Position ${describePosition(member.position, now)}`
                : member.watching
                  ? 'Watching in a browser'
                  : 'Not sharing'}
            </Muted>
          </Card>
        ))}
      </Cards>
      <Muted>
        This browser shows the group. It does not share your location.
      </Muted>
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

const Join = ({
  owner,
  onJoined,
}: {
  owner: string;
  onJoined: (joined: Joined) => void;
}) => {
  const { busy, problem, run } = useAction();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(WatchForm),
    defaultValues: { code: '', name: '' },
  });
  const { errors } = formState;

  const join = handleSubmit(({ code, name }) => {
    run(async () => {
      const { token } = await call<Membership>(
        'POST',
        `/groups/${encodeURIComponent(code)}/members`,
        { body: { name, watching: true } },
      );
      saveJoinedGroup({ code, token, owner });
      onJoined({ code, token, owner });
    });
  });

  return (
    <CardForm
      onSubmit={(event) => {
        void join(event);
      }}
    >
      <h3>Watch your group</h3>
      <TextField
        label="Group code"
        error={errors.code?.message}
        maxLength={6}
        autoCapitalize="characters"
        autoCorrect="off"
        required
        {...register('code')}
      />
      <TextField
        label="Your name, as the group sees it"
        error={errors.name?.message}
        maxLength={40}
        required
        {...register('name')}
      />
      <Button type="submit" disabled={busy}>
        Join
      </Button>
      <Failure message={problem} />
    </CardForm>
  );
};

const Published = ({ showOnMap }: { showOnMap: boolean }) => {
  const now = useNow();
  const { busy, problem, run } = useAction();
  const { layers } = useViewState();
  const hidden = !showsGroups(layers);
  const { data, error, reload } = useResource(
    'published-groups',
    () => call<PublishedGroup[]>('GET', '/event/groups'),
    15_000,
  );

  useMarks(
    showOnMap && !hidden
      ? (data ?? []).map(
          ({ id, lat, lon, name, at, approximate, simulated }) => ({
            id,
            lat,
            lon,
            label: `${simulated ? 'Simulated: ' : ''}${name} · ${describeGroupPosition({ at, approximate }, now)}`,
            tone: toneOf(at, now, simulated),
            rough: approximate === true,
          }),
        )
      : [],
  );

  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;

  return (
    <>
      <h3>Published groups</h3>
      {/* Once in a group, the map never pins these, so the switch would change nothing. */}
      {showOnMap && hidden ? (
        <Muted>
          Other groups are hidden on the map. Turn on “Other groups” in the map
          layers to see them there.
        </Muted>
      ) : null}
      {error ? (
        <Failure message="Can't update right now. Check each position's age." />
      ) : null}
      {data.length === 0 ? <p>No group is showing where it is.</p> : null}
      <Cards>
        {data.map((group) => (
          <Card key={group.id}>
            {group.simulated ? <SimulatedMark /> : null}
            <b>{[group.name, group.tag].filter(Boolean).join(' · ')}</b>
            <Muted as="span">{`${String(group.trucks)} ${group.trucks === 1 ? 'truck' : 'trucks'} · ${describeGroupPosition(group, now)}`}</Muted>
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
          </Card>
        ))}
      </Cards>
      <Failure message={problem} />
    </>
  );
};

/** Stays the same for one account, so another can't pick up its group. */
const ownerOf = ({ email, connections }: Account) =>
  email ?? connections[0]?.id ?? '';

export const Groups = () => {
  const account = useAccount();
  const [joined, setJoined] = useState(joinedGroup);
  const owner = account.data ? ownerOf(account.data) : null;
  // Signed out, or someone else signed in: this group is not theirs to see.
  const stale =
    joined !== null &&
    account.data !== undefined &&
    (account.data === null || joined.owner !== owner);

  useEffect(() => {
    if (!stale) return;
    saveJoinedGroup(null);
    // Best effort: the group also ends on its own.
    call('DELETE', `/groups/${joined.code}/members/me`, {
      headers: bearer(joined),
    }).catch(() => undefined);
  }, [stale, joined]);

  const mine = joined && !stale && owner !== null ? joined : null;

  return (
    <Panel title="Groups">
      {account.data === undefined ? (
        account.error ? (
          <Problem error={account.error} onRetry={account.reload} />
        ) : (
          <Waiting />
        )
      ) : mine ? (
        <Mine
          joined={mine}
          onLeft={() => {
            setJoined(null);
          }}
        />
      ) : owner === null ? (
        <ButtonAnchor href="/account">Sign in to watch your group</ButtonAnchor>
      ) : (
        <Join owner={owner} onJoined={setJoined} />
      )}
      {/* The map shows one set at a time: your group's trucks once you are in one. */}
      <Published showOnMap={!mine} />
    </Panel>
  );
};
