import { useState } from 'react';
import { accountActions } from '@/actions/accountActions';
import { offersPasskeys } from '@/hooks/offersPasskeys';
import { useAccount } from '@/hooks/useAccount';
import { useBackCloses } from '@/hooks/useBackCloses';
import { useSignInOptions } from '@/hooks/useSignInOptions';
import { EnterCode, EnterEmail } from './EmailCode';
import { Paragraph, PrimaryButton, Section } from './form';
import { ProviderButton } from './ProviderButton';

const Choose = ({
  onSent,
  onSignedIn,
}: {
  onSent: (email: string) => void;
  onSignedIn: (() => void) | undefined;
}) => {
  const { data, problem } = useSignInOptions();
  const { account } = useAccount();
  const passkeys = offersPasskeys(data);
  if (!data)
    return (
      <Section>
        <Paragraph muted>{problem ?? 'Loading…'}</Paragraph>
      </Section>
    );

  return (
    <>
      {passkeys ? (
        // A section of its own, as the main button has. Only for people who added one.
        <Section footer="If you added a passkey, your face, fingerprint or screen lock is all it takes.">
          <PrimaryButton
            label="Sign in with a passkey"
            onPress={async () => {
              if (await accountActions.signInWithPasskey()) onSignedIn?.();
            }}
          />
        </Section>
      ) : null}
      {data.providers.length > 0 ? (
        <Section>
          {data.providers.map((provider) => (
            <ProviderButton
              key={provider}
              provider={provider}
              onPress={async () => {
                if (await accountActions.signInWith(provider)) onSignedIn?.();
              }}
            />
          ))}
        </Section>
      ) : null}
      {data.email ? (
        <EnterEmail
          {...(data.providers.length > 0 ? { title: 'Or use your email' } : {})}
          footer="Use the address you registered with. We'll email you a code, so there's no password. If you're new here, this makes your account."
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

/**
 * Every way to sign in, as sections of a Form. `onSignedIn` is for a screen that was opened to
 * sign in, so it can close itself.
 */
export const SignInChoices = ({ onSignedIn }: { onSignedIn?: () => void }) => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  useBackCloses(sentTo !== null, () => {
    setSentTo(null);
  });

  return sentTo ? (
    <EnterCode
      email={sentTo}
      label="Sign in"
      onSend={accountActions.sendCode}
      onCode={async (code) => {
        await accountActions.finishWithCode(sentTo, code);
        onSignedIn?.();
      }}
      onBack={() => {
        setSentTo(null);
      }}
    />
  ) : (
    <Choose onSent={setSentTo} onSignedIn={onSignedIn} />
  );
};
