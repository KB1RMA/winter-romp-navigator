import { useState } from 'react';
import { simulationActions } from '@/actions/simulationActions';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { useSimulation } from '@/hooks/useSimulation';
import { formatTime } from '@/model/geo';
import {
  ActionRow,
  InfoRow,
  Paragraph,
  PickerRow,
  Section,
  SwitchRow,
} from './form';

const Unavailable = ({ why }: { why: string }) => (
  <Section>
    <Paragraph muted>{why}</Paragraph>
  </Section>
);

const GROUPS = [3, 4, 5, 6].map((count) => ({
  value: count,
  label: String(count),
}));
const MINUTES = [15, 30, 60].map((minutes) => ({
  value: minutes,
  label: `${minutes} min`,
}));

/**
 * Starts and stops made-up groups, on servers that allow it. Starting one needs demo mode, but a running one can
 * always be stopped.
 */
export const SimulationControls = ({ token }: { token: string }) => {
  const { refresh } = useLive();
  const { session, demoMode } = useAppState();
  const now = useNow();
  const { allowed, status, checkAgain } = useSimulation(token);
  const [groups, setGroups] = useState(4);
  const [minutes, setMinutes] = useState(30);
  const [withMembers, setWithMembers] = useState(true);
  if (allowed === null)
    return (
      <Section>
        <Paragraph muted>Not loaded yet.</Paragraph>
        <ActionRow label="Check again" onPress={checkAgain} />
      </Section>
    );
  if (!allowed)
    return <Unavailable why="This server doesn't allow simulations." />;

  const showChange = async () => {
    checkAgain();
    await refresh();
  };

  if (status && status.endsAt > now)
    return (
      <Section
        title="Simulation"
        footer="Everyone on this server sees these made-up trucks, in purple. They are not in the truck counts."
      >
        <InfoRow title="Running until" value={formatTime(status.endsAt)} />
        <InfoRow title="Simulated groups" value={String(status.groups)} />
        {status.members ? (
          <InfoRow
            title="Added to a group"
            value={`${status.members} members`}
          />
        ) : null}
        <ActionRow
          label="Stop simulation"
          danger
          onPress={async () => {
            await simulationActions.stop(token);
            await showChange();
          }}
        />
      </Section>
    );

  if (!demoMode)
    return (
      <Unavailable why="Turn on Demo mode in Map settings to start one." />
    );

  return (
    <Section
      title="Simulation"
      footer="Puts made-up groups on the map for everyone on this server, clearly marked. One stops and one goes quiet. For testing only."
    >
      <PickerRow
        label="Groups"
        value={groups}
        options={GROUPS}
        onChange={setGroups}
      />
      <PickerRow
        label="Stops after"
        value={minutes}
        options={MINUTES}
        onChange={setMinutes}
      />
      {session ? (
        <SwitchRow
          label="Add members to my group"
          value={withMembers}
          onChange={setWithMembers}
        />
      ) : null}
      <ActionRow
        label="Start simulation"
        busyLabel="Starting…"
        onPress={async () => {
          await simulationActions.start(token, {
            groups,
            minutes,
            withMembers,
          });
          await showChange();
        }}
      />
    </Section>
  );
};
