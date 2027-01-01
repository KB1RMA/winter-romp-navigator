import { groupActions } from '@/actions/groupActions';
import { zodResolver } from '@hookform/resolvers/zod';
import { GroupForm } from '@romp/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { EventGate } from '@/components/EventGate';
import { Form, PrimaryButton, Section, SwitchRow } from '@/components/form';
import { refuse, TextField } from '@/components/formFields';
import { ProfileSection } from '@/components/ProfileSection';
import { RadioField } from '@/components/RadioFields';
import { SharingChoice } from '@/components/SharingSwitch';
import { agreeToTerms } from '@/components/terms';
import { VisibilitySwitch } from '@/components/VisibilitySwitch';
import { useAppState } from '@/hooks/useAppState';
import { CHANNEL_NOTE, draftRadio } from '@/model/radio';

const StartGroup = () => {
  const { profile } = useAppState();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(GroupForm),
    defaultValues: { name: '', tag: '', radio: draftRadio(null) },
  });
  const name = useWatch({ control, name: 'name' });
  const [share, setShare] = useState(false);
  const [published, setPublished] = useState(true);
  const [nearby, setNearby] = useState(true);

  return (
    <Form>
      <Section title="Group">
        <TextField
          control={control}
          name="name"
          label="Group name"
          placeholder="Required"
          autoCorrect={false}
          autoCapitalize="words"
          maxLength={40}
        />
        <TextField
          control={control}
          name="tag"
          label="Tag"
          placeholder="Series trucks, beginners"
          autoCorrect={false}
          maxLength={40}
        />
      </Section>
      <Section footer={CHANNEL_NOTE}>
        <RadioField control={control} />
      </Section>
      <ProfileSection />
      <SharingChoice value={share} onChange={setShare} />
      <Section footer="Everyone at the event can see the group's name, tag, number of trucks and center point, and whether that point is approximate. Names stay private.">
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
          onPress={handleSubmit(async (group) => {
            if (!(await agreeToTerms())) return;
            await groupActions.createGroup(group);
            router.dismissTo('/group');
            await groupActions.openUp({ published, share, nearby });
          }, refuse)}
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
