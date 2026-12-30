import { useState } from 'react';
import { Alert } from 'react-native';
import { PrimaryButton, Section, TextRow } from '@/components/form';
import { OrganizerGate } from '@/components/OrganizerGate';
import { showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useOrganizer } from '@/hooks/useOrganizer';

const Announce = ({ token }: { token: string }) => {
  const { refresh } = useLive();
  const { announce } = useOrganizer();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sent, setSent] = useState(0);

  const send = async () => {
    await announce(token, { title, body });
    setTitle('');
    setBody('');
    setSent((count) => count + 1);
    await refresh();
  };

  return (
    <>
      <Section
        {...(sent > 0 ? { footer: 'Sent. It is on the News tab.' } : {})}
      >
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

export default function AnnounceScreen() {
  return (
    <OrganizerGate permission="announce">
      {(token) => <Announce token={token} />}
    </OrganizerGate>
  );
}
