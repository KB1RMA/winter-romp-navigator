import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '@/hooks/useAccount';
import { Form, Paragraph, PrimaryButton, Section } from './form';
import { colors } from './ui';

/** Stands in for the whole app once access is limited. It hides the map, but does not protect it: see docs/accounts.md. */
export const LockedScreen = () => {
  const { account } = useAccount();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <Form>
        <Section title="No Whining">
          <Paragraph>
            {account
              ? "Your account isn't matched to a registration for this year's Winter Romp yet."
              : 'This app is for people registered for the Winter Romp. Sign in with the email address you registered with.'}
          </Paragraph>
        </Section>
        <Section>
          <PrimaryButton
            label={account ? 'Open my account' : 'Sign in'}
            onPress={() => {
              router.push('/account');
            }}
          />
        </Section>
      </Form>
    </SafeAreaView>
  );
};
