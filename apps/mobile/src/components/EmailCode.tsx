import { useState } from 'react';
import { Platform } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { ActionRow, PrimaryButton, Section, TextRow } from './form';

export const EnterEmail = ({
  title,
  footer,
  initial = '',
  onSend,
}: {
  title?: string;
  footer: string;
  initial?: string;
  onSend: (email: string) => Promise<void>;
}) => {
  const [email, setEmail] = useState(initial);

  return (
    <>
      <Section {...(title ? { title } : {})} footer={footer}>
        <TextRow
          label="Email"
          placeholder="you@example.com"
          defaultValue={initial}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Email me a code"
          disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
          onPress={() => onSend(email.trim())}
        />
      </Section>
    </>
  );
};

export const EnterCode = ({
  email,
  hint = '',
  label,
  onSend,
  onCode,
  onBack,
}: {
  email: string;
  /** What else could be wrong if no code arrives. */
  hint?: string;
  label: string;
  onSend: (email: string) => Promise<void>;
  onCode: (code: string) => Promise<void>;
  onBack: () => void;
}) => {
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(1);
  const { tablet } = useLayout();

  return (
    <>
      <Section
        footer={`Sent to ${email}. It works for 10 minutes. If it doesn't arrive, check your spam folder.${hint}`}
      >
        <TextRow
          key={sent}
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
          label={label}
          disabled={!/^\d{6}$/.test(code)}
          onPress={() => onCode(code)}
        />
      </Section>
      <Section>
        <ActionRow
          label="Send another code"
          onPress={async () => {
            await onSend(email);
            setCode('');
            setSent(sent + 1);
          }}
        />
        <ActionRow label="Use another address" onPress={onBack} />
      </Section>
    </>
  );
};
