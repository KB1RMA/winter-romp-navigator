import { groupActions } from '@/actions/groupActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { EventGate } from '@/components/EventGate';
import {
  Form,
  PrimaryButton,
  Section,
  SwitchRow,
  TextRow,
} from '@/components/form';
import { ProfileSection } from '@/components/ProfileSection';
import { RadioFields } from '@/components/RadioFields';
import { SharingChoice } from '@/components/SharingSwitch';
import { agreeToTerms } from '@/components/terms';
import { VisibilitySwitch } from '@/components/VisibilitySwitch';
import { useAppState } from '@/hooks/useAppState';
import { CHANNEL_NOTE, draftRadio, readRadio } from '@/model/radio';

const StartGroup = () => {
  const { profile } = useAppState();
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [radio, setRadio] = useState(() => draftRadio(null));
  const [share, setShare] = useState(false);
  const [published, setPublished] = useState(true);
  const [nearby, setNearby] = useState(true);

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
      <SharingChoice value={share} onChange={setShare} />
      <Section footer="Everyone at the event can see the group's name, tag, number of trucks and center point. Names stay private.">
        <VisibilitySwitch published={published} onChange={setPublished} />
      </Section>
      <Section footer="For the first 10 minutes, people close by can ask to join without the group code. You choose who gets in.">
        <SwitchRow
          label="Let people nearby join"
          value={nearby}
          onChange={setNearby}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Start group"
          disabled={!profile.name.trim() || !name.trim()}
          onPress={async () => {
            if (!(await agreeToTerms())) return;
            await groupActions.createGroup({
              name,
              tag,
              radio: readRadio(radio),
            });
            router.dismissTo('/group');
            await groupActions.openUp({ published, share, nearby });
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
