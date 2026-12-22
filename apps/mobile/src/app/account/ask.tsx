import { accountActions } from '@/actions/accountActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { Form, PrimaryButton, Section, TextRow } from '@/components/form';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';

export default function AskScreen() {
  const { account } = useAccount();
  const { profile } = useAppState();
  const [name, setName] = useState(account?.request?.name ?? profile.name);
  const [message, setMessage] = useState(account?.request?.message ?? '');

  return (
    <Form>
      <Section footer="Say who you're coming with, or which name or address the registration is under. The organizers see this and your email address.">
        <TextRow
          label="Name"
          placeholder="First and last"
          defaultValue={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
        />
        <TextRow
          label="Message"
          defaultValue={message}
          onChangeText={setMessage}
          maxLength={300}
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Send to the organizers"
          disabled={!name.trim()}
          onPress={async () => {
            await accountActions.askForAccess(name, message);
            router.back();
          }}
        />
      </Section>
    </Form>
  );
}
