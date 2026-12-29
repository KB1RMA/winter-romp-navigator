import { router } from 'expo-router';
import { useAccount } from '@/hooks/useAccount';
import { PrimaryButton, Section } from './form';

/** Asks for a sign-in on a screen that cannot work without one. */
export const SignInSection = () => {
  const { ended } = useAccount();

  return (
    <Section
      title={ended ? 'Your sign-in has ended' : 'Sign in first'}
      footer="The app needs an account the organizers have approved, so that only people at the event see it."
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
