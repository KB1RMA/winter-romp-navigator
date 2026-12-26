import { accountActions } from '@/actions/accountActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { EnterCode, EnterEmail } from '@/components/EmailCode';
import { Form, Paragraph, Section } from '@/components/form';
import { CloseAccountButton } from '@/components/HeaderButtons';
import { ProviderButton } from '@/components/ProviderButton';
import { useAccount } from '@/hooks/useAccount';
import { useBackCloses } from '@/hooks/useBackCloses';
import { useSignInOptions } from '@/hooks/useSignInOptions';

const Choose = ({ onSent }: { onSent: (email: string) => void }) => {
  const { data, problem } = useSignInOptions();
  const { account } = useAccount();
  if (!data)
    return (
      <Section>
        <Paragraph muted>{problem ?? 'Loading…'}</Paragraph>
      </Section>
    );

  return (
    <>
      {data.providers.length > 0 ? (
        <Section>
          {data.providers.map((provider) => (
            <ProviderButton
              key={provider}
              provider={provider}
              onPress={async () => {
                if (await accountActions.signInWith(provider)) router.back();
              }}
            />
          ))}
        </Section>
      ) : null}
      {data.email ? (
        <EnterEmail
          {...(data.providers.length > 0 ? { title: 'Or use your email' } : {})}
          footer="Use the address you registered with. We'll email you a code, so there's no password."
          initial={account?.email ?? ''}
          onSend={async (email) => {
            await accountActions.sendCode(email);
            onSent(email);
          }}
        />
      ) : null}
      {!data.email && data.providers.length === 0 ? (
        <Section>
          <Paragraph>Signing in is not set up on this server yet.</Paragraph>
        </Section>
      ) : null}
    </>
  );
};

export default function SignInScreen() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  useBackCloses(sentTo !== null, () => {
    setSentTo(null);
  });

  return (
    <>
      <CloseAccountButton />
      <Form>
        {sentTo ? (
          <EnterCode
            email={sentTo}
            label="Sign in"
            onSend={accountActions.sendCode}
            onCode={async (code) => {
              await accountActions.finishWithCode(sentTo, code);
              router.back();
            }}
            onBack={() => {
              setSentTo(null);
            }}
          />
        ) : (
          <Choose onSent={setSentTo} />
        )}
      </Form>
    </>
  );
}
