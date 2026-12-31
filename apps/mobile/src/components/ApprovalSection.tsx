import {
  type Account,
  describeVehicle,
  REGISTERED_AS_LABELS,
} from '@romp/shared';
import { router } from 'expo-router';
import { accountActions } from '@/actions/accountActions';
import { useAccount, useFreshAccount } from '@/hooks/useAccount';
import { useNotifications } from '@/hooks/useNotifications';
import { ActionRow, InfoRow, Paragraph, PrimaryButton, Section } from './form';
import { ProfileForm } from './ProfileForm';

const openAccount = () => {
  router.push('/account');
};

/** Deleting an account has to be within reach even for someone who is never let in. */
const AccountRows = ({ email }: Pick<Account, 'email'>) => (
  <Section {...(email ? { footer: `Signed in as ${email}.` } : {})}>
    <ActionRow label="Check again" onPress={accountActions.refresh} />
    <ActionRow label="My account" opens onPress={openAccount} />
    <ActionRow label="Sign out" onPress={accountActions.signOut} />
  </Section>
);

const Waiting = ({
  account: { email, vehicle },
  request,
}: {
  account: Account;
  request: NonNullable<Account['request']>;
}) => {
  const { allowed, enable } = useNotifications();
  const { name, attending, registeredAs, message } = request;

  return (
    <>
      <Section
        title="Waiting for approval"
        {...(email
          ? { footer: `We'll email ${email} as soon as you're approved.` }
          : {})}
      >
        <Paragraph>
          The organizers have your request. They check it against the event's
          registrations, and let in the people who are coming.
        </Paragraph>
        <Paragraph muted>
          After that you download the trail map, and you're ready to go.
        </Paragraph>
      </Section>
      {allowed ? null : (
        <Section footer="Hear the moment you're approved. You also get the organizers' news.">
          <PrimaryButton label="Notify me when I'm approved" onPress={enable} />
        </Section>
      )}
      {email ? null : (
        <Section footer="Your account has no email address, so we have no other way to reach you.">
          <ActionRow
            label="Add an email address"
            opens
            onPress={() => {
              router.push('/account/email');
            }}
          />
        </Section>
      )}
      <Section title="What you sent">
        <InfoRow
          title={name}
          detail={
            attending
              ? `${REGISTERED_AS_LABELS[attending]} ${registeredAs ?? ''}`
              : undefined
          }
        />
        {vehicle ? <InfoRow title={describeVehicle(vehicle)} /> : null}
        {message ? <Paragraph muted>{message}</Paragraph> : null}
        <ActionRow
          label="Change it"
          opens
          onPress={() => {
            router.push('/account/ask');
          }}
        />
      </Section>
      <AccountRows email={email} />
    </>
  );
};

/** For someone who has signed in and has not been let in: their profile, then the wait. */
export const ApprovalSection = () => {
  const { account } = useAccount();
  useFreshAccount();

  // Signed in on a signal too weak for the rest.
  if (!account)
    return (
      <Section title="You're signed in" footer="This needs a signal.">
        <ActionRow label="Load my account" onPress={accountActions.refresh} />
        <ActionRow label="Sign out" onPress={accountActions.signOut} />
      </Section>
    );
  const { request, email } = account;

  if (request?.status === 'declined')
    return (
      <>
        <Section title="Not approved">
          <Paragraph>
            The organizers declined your request. Contact them if you think
            that's a mistake.
          </Paragraph>
        </Section>
        <AccountRows email={email} />
      </>
    );
  if (request) return <Waiting account={account} request={request} />;

  return (
    <>
      <Section title="Ask for access">
        <Paragraph>
          You have an account. Now tell the organizers who you are. They check
          everyone against the event's registrations, and approve only
          registered attendees. Register for the event at winterromp.me.
        </Paragraph>
      </Section>
      <ProfileForm account={account} />
      <AccountRows email={email} />
    </>
  );
};
