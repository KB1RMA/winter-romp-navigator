import { groupActions } from '@/actions/groupActions';
import { type ReactNode, useState } from 'react';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';
import { Form, PrimaryButton, Section, TextRow } from './form';
import { SignInSection } from './SignInSection';

const EnterEventCode = () => {
  const [code, setCode] = useState('');

  return (
    <>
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
    </>
  );
};

/** Group and event features need an account and the code organizers hand out. The map never does. */
export const EventGate = ({ children }: { children: ReactNode }) => {
  const { eventCode } = useAppState();
  const { signedIn } = useAccount();
  if (eventCode && signedIn) return children;

  return <Form>{signedIn ? <EnterEventCode /> : <SignInSection />}</Form>;
};
