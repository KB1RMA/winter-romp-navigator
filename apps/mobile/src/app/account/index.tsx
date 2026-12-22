import { accountActions } from '@/actions/accountActions';
import type { Account } from '@romp/shared';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { showError } from '@/components/ui';
import { useAccount } from '@/hooks/useAccount';

const signIn = () => {
  router.push('/account/sign-in');
};

const askToJoin = () => {
  router.push('/account/ask');
};

const Request = ({ request }: { request: Account['request'] }) => {
  if (!request)
    return (
      <Section footer="If you registered with another address, or came with someone who registered, the organizers can add you.">
        <ActionRow label="Ask to join" opens onPress={askToJoin} />
      </Section>
    );

  switch (request.status) {
    case 'pending':
      return (
        <Section
          title="Your request"
          footer="The organizers have it. Check back here for their answer."
        >
          <ActionRow
            label="Waiting for an answer"
            detail="Tap to change it"
            opens
            onPress={askToJoin}
          />
        </Section>
      );
    case 'approved':
      return (
        <Section title="Your request">
          <Paragraph>The organizers approved your request.</Paragraph>
        </Section>
      );
    case 'declined':
      return (
        <Section title="Your request">
          <Paragraph>
            The organizers declined your request. Contact them if you think
            that&apos;s a mistake.
          </Paragraph>
        </Section>
      );
  }
};

const Registrations = ({
  administrator,
  year,
  registrations,
  request,
}: Account) => (
  <>
    <Section title={`Winter Romp ${year}`}>
      {registrations.length === 0 ? (
        <Paragraph muted>No registration found for your address yet.</Paragraph>
      ) : (
        registrations.map(({ id, name, vehicle, partySize }) => (
          <InfoRow
            key={id}
            title={vehicle || 'Registered'}
            detail={name}
            value={`Party of ${partySize}`}
          />
        ))
      )}
    </Section>
    {registrations.length > 0 || administrator ? null : (
      <Request request={request} />
    )}
  </>
);

const confirmDelete = () => {
  Alert.alert(
    'Delete your account?',
    "This can't be undone. Your event registration stays with the organizers.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          accountActions.deleteAccount().catch(showError);
        },
      },
    ],
  );
};

export default function AccountScreen() {
  const { account, ended, open } = useAccount();

  if (!account)
    return (
      <Form>
        <Section
          footer={
            open
              ? 'Signing in is optional. The map, groups and news work without it.'
              : 'Use the email address you registered with.'
          }
        >
          <Paragraph>
            Sign in to match this device with your Winter Romp registration.
          </Paragraph>
        </Section>
        <Section>
          <PrimaryButton label="Sign in" onPress={signIn} />
        </Section>
      </Form>
    );

  return (
    <Form>
      <Section title="Email">
        {account.emails.map((email) => (
          <InfoRow key={email} title={email} />
        ))}
      </Section>
      {ended ? (
        <Section footer="You were signed out after a long time without using your account.">
          <ActionRow label="Sign in again" opens onPress={signIn} />
        </Section>
      ) : null}
      <Registrations {...account} />
      {account.administrator && !ended ? (
        <Section title="Administrator">
          <ActionRow
            label="Requests to join"
            opens
            onPress={() => {
              router.push('/account/requests');
            }}
          />
        </Section>
      ) : null}
      <Section
        footer={`Deleting your account removes your email address and request. The organizers' registration list is separate, and is deleted from this app on July 1, ${account.year}.`}
      >
        <ActionRow label="Sign out" onPress={accountActions.signOut} />
        {ended ? null : (
          <ActionRow label="Delete account" danger onPress={confirmDelete} />
        )}
      </Section>
    </Form>
  );
}
