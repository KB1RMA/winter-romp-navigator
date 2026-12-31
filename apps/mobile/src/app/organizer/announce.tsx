import { zodResolver } from '@hookform/resolvers/zod';
import { AnnouncementForm } from '@romp/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import { PrimaryButton, Section } from '@/components/form';
import { TextField } from '@/components/formFields';
import { OrganizerGate } from '@/components/OrganizerGate';
import { showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useOrganizer } from '@/hooks/useOrganizer';

const Announce = ({ token }: { token: string }) => {
  const { refresh } = useLive();
  const { announce } = useOrganizer();
  const { control, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(AnnouncementForm),
    defaultValues: { title: '', body: '' },
    mode: 'onChange',
  });
  const [sent, setSent] = useState(0);

  const send = async (news: { title: string; body: string }) => {
    await announce(token, news);
    reset();
    setSent((count) => count + 1);
    await refresh();
  };

  return (
    <>
      <Section
        {...(sent > 0 ? { footer: 'Sent. It is on the News tab.' } : {})}
      >
        <TextField
          key={`title-${sent}`}
          control={control}
          name="title"
          label="Title"
          placeholder="Required"
          maxLength={80}
        />
        <TextField
          key={`body-${sent}`}
          control={control}
          name="body"
          label="Message"
          maxLength={500}
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Send to everyone"
          disabled={!formState.isValid}
          onPress={handleSubmit((news) => {
            Alert.alert('Send to everyone?', news.title, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Send',
                onPress: () => {
                  send(news).catch(showError);
                },
              },
            ]);
          })}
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
