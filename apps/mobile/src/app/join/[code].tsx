import { groupActions } from '@/actions/groupActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { EventGate } from '@/components/EventGate';
import { ActionRow, Form, Paragraph, Section } from '@/components/form';
import { JoinForm } from '@/components/JoinForm';
import { useAppState } from '@/hooks/useAppState';

/** Opened from an invite link or QR code: romp://join/ABC234?event=CODE */
export default function JoinScreen() {
  const { code, event } = useLocalSearchParams<{
    code: string;
    event?: string;
  }>();
  const router = useRouter();
  const { session, eventCode } = useAppState();

  useEffect(() => {
    if (event && !eventCode)
      groupActions.setEventCode(event).catch(console.warn);
  }, [event, eventCode]);

  const showGroup = () => {
    router.dismissTo('/group');
  };

  return (
    <EventGate>
      <Form>
        {session ? (
          <Section title="You're already in a group">
            <Paragraph>{`Leave your current group before joining ${code}.`}</Paragraph>
            <ActionRow label="Go to my group" onPress={showGroup} />
          </Section>
        ) : (
          <JoinForm key={code} initialCode={code} onDone={showGroup} />
        )}
      </Form>
    </EventGate>
  );
}
