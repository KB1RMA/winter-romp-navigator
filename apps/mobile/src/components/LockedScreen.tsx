import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '@/hooks/useAccount';
import { ApprovalSection } from './ApprovalSection';
import { Form, Paragraph, PrimaryButton, Section } from './form';
import { colors } from './ui';

/** Stands in for the whole app until someone is let in. It hides the map, but does not protect it: see docs/accounts.md. */
export const LockedScreen = () => {
  const { signedIn } = useAccount();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <Form>
        {signedIn ? (
          <ApprovalSection />
        ) : (
          <>
            <Section title="No Whining">
              <Paragraph>
                This app is for people the Winter Romp organizers have let in.
                Sign in with the email address you registered with.
              </Paragraph>
            </Section>
            <Section>
              <PrimaryButton
                label="Sign in"
                onPress={() => {
                  router.push('/account');
                }}
              />
            </Section>
          </>
        )}
      </Form>
    </SafeAreaView>
  );
};
