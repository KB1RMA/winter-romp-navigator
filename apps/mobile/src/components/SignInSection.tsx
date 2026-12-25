import { router } from 'expo-router';
import { useAccount } from '@/hooks/useAccount';
import { PrimaryButton, Section } from './form';

/** Asks for a sign-in on a screen that cannot work without one. */
export const SignInSection = () => {
  const { ended } = useAccount();

  return (
    <Section
      title={ended ? 'Your sign-in has ended' : 'Sign in first'}
      footer="Groups, news and reports need an account, so that only people at the event see them. The trail map works without one."
    >
      <PrimaryButton
        label={ended ? 'Sign in again' : 'Sign in'}
        onPress={() => {
          router.push('/account/sign-in');
        }}
      />
    </Section>
  );
};
