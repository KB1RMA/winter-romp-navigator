import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from '@/hooks/useAccount';
import { ApprovalSection } from './ApprovalSection';
import { Form, InfoRow, Paragraph, Section } from './form';
import { SignInChoices } from './SignInChoices';
import { colors } from './ui';

const STEPS = [
  { title: 'Make an account', detail: 'Or sign in to the one you have' },
  { title: 'Say who you are', detail: 'So the organizers recognize you' },
  {
    title: 'Get approved',
    detail: 'They check you against the registrations',
  },
  { title: 'Download the trail map', detail: 'It works without a signal' },
];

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
            <Section title="Welcome to No Whining">
              <Paragraph>
                A companion app for the Winter Romp, with its trail map. Only
                registered attendees are approved for access. Register for the
                event at winterromp.me.
              </Paragraph>
            </Section>
            <Section title="Getting in">
              {STEPS.map(({ title, detail }, index) => (
                <InfoRow
                  key={title}
                  title={`${String(index + 1)}. ${title}`}
                  detail={detail}
                />
              ))}
            </Section>
            <SignInChoices />
          </>
        )}
      </Form>
    </SafeAreaView>
  );
};
