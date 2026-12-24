import { useState } from 'react';
import { Alert } from 'react-native';
import {
  ActionRow,
  Form,
  InfoRow,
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

const TruckCount = ({ organizerKey }: { organizerKey: string }) => {
  const { stats, failed } = useOrganizerStats(organizerKey);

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
  const { key, unlock, lock, announce } = useOrganizer();
  const [entered, setEntered] = useState('');

  if (!key) {
    return (
      <Form>
        <Section footer="For the people running the event.">
          <TextRow
            label="Key"
            placeholder="Organizer key"
            onChangeText={setEntered}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Section>
        <Section>
          <PrimaryButton
            label="Unlock"
            disabled={!entered.trim()}
            onPress={async () => {
              await unlock(entered.trim());
              setEntered('');
            }}
          />
        </Section>
      </Form>
    );
  }

  return (
    <Form>
      <TruckCount organizerKey={key} />
      <Announce
        onSend={async (announcement) => {
          await announce(key, announcement);
          await refresh();
        }}
      />
      <FlaggedReports organizerKey={key} />
      <FlaggedGroups organizerKey={key} />
      <SimulationControls organizerKey={key} />
      <Section>
        <ActionRow label="Lock organizer tools" onPress={lock} />
      </Section>
    </Form>
  );
}
