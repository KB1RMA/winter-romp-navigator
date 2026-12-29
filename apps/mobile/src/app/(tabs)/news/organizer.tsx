import { useState } from 'react';
import { Alert } from 'react-native';
import {
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
  TextRow,
} from '@/components/form';
import { FlaggedGroups } from '@/components/FlaggedGroups';
import { FlaggedReports } from '@/components/FlaggedReports';
import { SimulationControls } from '@/components/SimulationControls';
import { showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useOrganizer, useOrganizerStats } from '@/hooks/useOrganizer';

const TruckCount = ({ token }: { token: string }) => {
  const { stats, failed } = useOrganizerStats(token);

  return (
    <Section
      title="Trucks on the trails"
      footer={`${failed ? "Can't update right now. " : ''}Counts trucks that shared a location in the last 15 minutes, so the real number may be higher.`}
    >
      <InfoRow
        title="On the trails now"
        value={stats ? String(stats.trucksOnTrails) : '–'}
      />
      {stats?.groups.map(({ id, name, tag, onTrails, sharing }) => (
        <InfoRow
          key={id}
          title={name}
          detail={tag}
          value={`${onTrails} of ${sharing}`}
        />
      ))}
    </Section>
  );
};

const Announce = ({
  onSend,
}: {
  onSend: (announcement: { title: string; body: string }) => Promise<void>;
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(0);

  const send = async () => {
    await onSend({ title, body });
    setTitle('');
    setBody('');
    setSent((count) => count + 1);
  };

  return (
    <>
      <Section title="Send an announcement">
        <TextRow
          key={`title-${sent}`}
          label="Title"
          placeholder="Required"
          onChangeText={setTitle}
          maxLength={80}
        />
        <TextRow
          key={`body-${sent}`}
          label="Message"
          onChangeText={setBody}
          maxLength={500}
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Send to everyone"
          disabled={!title.trim()}
          onPress={() => {
            Alert.alert('Send to everyone?', title, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Send',
                onPress: () => {
                  send().catch(showError);
                },
              },
            ]);
          }}
        />
      </Section>
    </>
  );
};

export default function OrganizerScreen() {
  const { refresh } = useLive();
  const { token, can, announce } = useOrganizer();

  if (!token)
    return (
      <Form>
        <Section>
          <Paragraph muted>
            These are for accounts an administrator has given a role.
          </Paragraph>
        </Section>
      </Form>
    );

  return (
    <Form>
      {can('moderate') ? <TruckCount token={token} /> : null}
      {can('announce') ? (
        <Announce
          onSend={async (announcement) => {
            await announce(token, announcement);
            await refresh();
          }}
        />
      ) : null}
      {can('moderate') ? (
        <>
          <FlaggedReports token={token} />
          <FlaggedGroups token={token} />
        </>
      ) : null}
      {can('simulate') ? <SimulationControls token={token} /> : null}
    </Form>
  );
}
