import { zodResolver } from '@hookform/resolvers/zod';
import { CodeForm, EmailForm } from '@romp/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Platform } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { ActionRow, PrimaryButton, Section } from './form';
import { TextField } from './formFields';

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
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(EmailForm),
    defaultValues: { email: initial },
    mode: 'onChange',
  });

  return (
    <>
      <Section {...(title ? { title } : {})} footer={footer}>
        <TextField
          control={control}
          name="email"
          label="Email"
          placeholder="you@example.com"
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
          disabled={!formState.isValid}
          onPress={handleSubmit(({ email }) => onSend(email))}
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
  const { control, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(CodeForm),
    defaultValues: { code: '' },
    mode: 'onChange',
  });
  const [sent, setSent] = useState(1);
  const { tablet } = useLayout();

  return (
    <>
      <Section
        footer={`Sent to ${email}. It works for 10 minutes. If it doesn't arrive, check your spam folder.${hint}`}
      >
        <TextField
          key={sent}
          control={control}
          name="code"
          label="Code"
          placeholder="6 digits"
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
          disabled={!formState.isValid}
          onPress={handleSubmit(({ code }) => onCode(code))}
        />
      </Section>
      <Section>
        <ActionRow
          label="Send another code"
          onPress={async () => {
            await onSend(email);
            reset();
            setSent(sent + 1);
          }}
        />
        <ActionRow label="Use another address" onPress={onBack} />
      </Section>
    </>
  );
};
