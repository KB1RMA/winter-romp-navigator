import { router } from 'expo-router';
import { accountActions } from '@/actions/accountActions';
import { useAccount } from '@/hooks/useAccount';
import { ActionRow, Paragraph, PrimaryButton, Section } from './form';

/** For someone who has signed in and has not been let in. */
export const ApprovalSection = () => {
  const { account } = useAccount();

  return (
    <>
      <Section title="Waiting for approval">
        <Paragraph>
          {account?.request?.status === 'declined'
            ? "The organizers declined your request. Contact them if you think that's a mistake."
            : "The organizers haven't approved your account yet. Open it to tell them who you are."}
        </Paragraph>
      </Section>
      <Section>
        <PrimaryButton
          label="Open my account"
          onPress={() => {
            router.push('/account');
          }}
        />
        <ActionRow label="Check again" onPress={accountActions.refresh} />
      </Section>
    </>
  );
};
