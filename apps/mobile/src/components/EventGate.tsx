import { groupActions } from '@/actions/groupActions';
import { type ReactNode, useState } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { Body, Button, Card, Field, Screen } from './ui';

/** Group and event features need the code organizers hand out. The map never does. */
export const EventGate = ({ children }: { children: ReactNode }) => {
  const { eventCode } = useAppState();
  const [code, setCode] = useState('');
  if (eventCode) return children;

  return (
    <Screen>
      <Card title="Enter the event code">
        <Body muted>
          Organizers give this to registered attendees. The trail map works
          without it.
        </Body>
        <Field
          label="Event code"
          value={code}
          onChangeText={setCode}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button
          label="Continue"
          onPress={() => groupActions.verifyEventCode(code.trim())}
          disabled={!code.trim()}
        />
      </Card>
    </Screen>
  );
};
