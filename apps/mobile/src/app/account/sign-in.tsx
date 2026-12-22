import { accountActions } from '@/actions/accountActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import {
  ActionRow,
  Form,
  PrimaryButton,
  Section,
  TextRow,
} from '@/components/form';
import { useAccount } from '@/hooks/useAccount';
import { useLayout } from '@/hooks/useLayout';

type Sent = { email: string; requestId: string };

const EnterEmail = ({ onSent }: { onSent: (sent: Sent) => void }) => {
  const [remembered] = useAccount().account?.emails ?? [];
  const [email, setEmail] = useState(remembered ?? '');

  return (
    <Form>
      <Section footer="Use the address you registered with. We'll email you a code, so there's no password.">
        <TextRow
          label="Email"
          placeholder="you@example.com"
          defaultValue={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          maxLength={254}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Email me a code"
          disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
          onPress={async () => {
            const { requestId } = await accountActions.startSignIn(
              email.trim(),
            );
            onSent({ email: email.trim(), requestId });
          }}
        />
      </Section>
    </Form>
  );
};

const EnterCode = ({
  sent: { email, requestId },
  onSent,
  onBack,
}: {
  sent: Sent;
  onSent: (sent: Sent) => void;
  onBack: () => void;
}) => {
  const [code, setCode] = useState('');
  const { tablet } = useLayout();

  return (
    <Form>
      <Section
        footer={`Sent to ${email}. It works for 10 minutes. If it doesn't arrive, check your spam folder.`}
      >
        <TextRow
          key={requestId}
          label="Code"
          placeholder="6 digits"
          onChangeText={setCode}
          // An iPad floats its number pad over the text below.
          keyboardType={
            tablet && Platform.OS === 'ios'
              ? 'numbers-and-punctuation'
              : 'number-pad'
          }
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Sign in"
          disabled={!/^\d{6}$/.test(code)}
          onPress={async () => {
            await accountActions.finishSignIn(requestId, code);
            router.dismissTo('/account');
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Send another code"
          onPress={async () => {
            const next = await accountActions.startSignIn(email);
            setCode('');
            onSent({ email, requestId: next.requestId });
          }}
        />
        <ActionRow label="Use another address" onPress={onBack} />
      </Section>
    </Form>
  );
};

export default function SignInScreen() {
  const [sent, setSent] = useState<Sent | null>(null);

  return sent ? (
    <EnterCode
      sent={sent}
      onSent={setSent}
      onBack={() => {
        setSent(null);
      }}
    />
  ) : (
    <EnterEmail onSent={setSent} />
  );
}
