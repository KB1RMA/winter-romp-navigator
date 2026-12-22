import { groupActions } from '@/actions/groupActions';
import { type ReactNode, useState } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { Form, PrimaryButton, Section, TextRow } from './form';

/** Group and event features need the code organizers hand out. The map never does. */
export const EventGate = ({ children }: { children: ReactNode }) => {
  const { eventCode } = useAppState();
  const [code, setCode] = useState('');
  if (eventCode) return children;

  return (
    <Form>
      <Section footer="Organizers give this to registered attendees. The trail map works without it.">
        <TextRow
          label="Event code"
          placeholder="Required"
          onChangeText={setCode}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Continue"
          onPress={() => groupActions.verifyEventCode(code.trim())}
          disabled={!code.trim()}
        />
      </Section>
    </Form>
  );
};
