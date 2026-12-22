import { groupActions } from '@/actions/groupActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { EventGate } from '@/components/EventGate';
import { Form, PrimaryButton, Section, TextRow } from '@/components/form';
import { ProfileSection } from '@/components/ProfileSection';
import { RadioFields } from '@/components/RadioFields';
import { useAppState } from '@/hooks/useAppState';
import { CHANNEL_NOTE, draftRadio, readRadio } from '@/model/radio';

const StartGroup = () => {
  const { profile } = useAppState();
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [radio, setRadio] = useState(() => draftRadio(null));

  return (
    <Form>
      <Section title="Group">
        <TextRow
          label="Group name"
          placeholder="Required"
          autoCorrect={false}
          autoCapitalize="words"
          onChangeText={setName}
          maxLength={40}
        />
        <TextRow
          label="Tag"
          placeholder="Series trucks, beginners"
          autoCorrect={false}
          onChangeText={setTag}
          maxLength={40}
        />
      </Section>
      <Section footer={CHANNEL_NOTE}>
        <RadioFields draft={radio} onChange={setRadio} />
      </Section>
      <ProfileSection />
      <Section>
        <PrimaryButton
          label="Start group"
          disabled={!profile.name.trim() || !name.trim()}
          onPress={async () => {
            await groupActions.createGroup({
              name,
              tag,
              radio: readRadio(radio),
            });
            router.dismissTo('/group');
          }}
        />
      </Section>
    </Form>
  );
};

export default function StartScreen() {
  return (
    <EventGate>
      <StartGroup />
    </EventGate>
  );
}
