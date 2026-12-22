import { groupActions } from '@/actions/groupActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { EventGate } from '@/components/EventGate';
import { JoinForm } from '@/components/JoinForm';
import { Body, Button, Card, Screen } from '@/components/ui';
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

  return (
    <EventGate>
      <Screen>
        {session ? (
          <Card title="You're already in a group">
            <Body>Leave your current group before joining {code}.</Body>
            <Button
              label="Go to my group"
              onPress={() => {
                router.navigate('/group');
              }}
            />
          </Card>
        ) : (
          <JoinForm
            key={code}
            initialCode={code}
            onDone={() => {
              router.navigate('/group');
            }}
          />
        )}
      </Screen>
    </EventGate>
  );
}
