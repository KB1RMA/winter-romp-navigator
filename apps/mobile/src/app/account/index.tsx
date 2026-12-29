import { accountActions } from '@/actions/accountActions';
import {
  type Account,
  describeVehicle,
  isRelay,
  PROVIDER_NAMES,
} from '@romp/shared';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  Section,
  SwitchRow,
} from '@/components/form';
import { CloseAccountButton } from '@/components/HeaderButtons';
import { SignInChoices } from '@/components/SignInChoices';
import { showError } from '@/components/ui';
import { useWaitingCount } from '@/hooks/useAccessRequests';
import { useAccount, useManagesPeople } from '@/hooks/useAccount';
import { useNotifications } from '@/hooks/useNotifications';
import { offersPasskeys } from '@/hooks/offersPasskeys';
import { useSignInOptions } from '@/hooks/useSignInOptions';

const signIn = () => {
  router.push('/account/sign-in');
};

const askToJoin = () => {
  router.push('/account/ask');
};

const Request = ({ request }: { request: Account['request'] }) => {
  if (!request)
    return (
      <Section
        title="Waiting for approval"
        footer="Say who you are so the organizers recognize you, especially if you registered with another address or came with someone who did."
      >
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
  email,
  year,
  registrations,
  request,
  access,
}: Account) => (
  <>
    <Section title={`Winter Romp ${year}`}>
      {registrations.length === 0 ? (
        <Paragraph muted>
          {email
            ? 'No registration found for your address yet.'
            : 'No registration found yet.'}
        </Paragraph>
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
    {registrations.length > 0 ||
    administrator ||
    (access.allowed && !request) ? null : (
      <Request request={request} />
    )}
  </>
);

const MyVehicle = ({ vehicle }: Account) =>
  vehicle === undefined ? null : (
    <Section title="Your vehicle">
      <ActionRow
        label={vehicle ? describeVehicle(vehicle) : 'Add your vehicle'}
        opens
        onPress={() => {
          router.push('/account/vehicle');
        }}
      />
    </Section>
  );

const Connections = ({ email, connections }: Account) => {
  const { data } = useSignInOptions();
  const connected = connections.map(({ provider }) => provider);
  const available = (data?.providers ?? []).filter(
    (provider) => !connected.includes(provider),
  );
  if (connections.length + available.length === 0) return null;
  const getsCodes = email !== null && !isRelay(email) && data?.email !== false;
  // Otherwise there would be no way back in.
  const onlyWayIn = !getsCodes && connections.length === 1;

  return (
    <Section
      title="Ways to sign in"
      {...(onlyWayIn
        ? {
            footer:
              'This is your only way to sign in. To disconnect it, first connect another or add an email address.',
          }
        : {})}
    >
      {connections.map(({ id, provider }) => (
        <ActionRow
          key={id}
          label={`Disconnect ${PROVIDER_NAMES[provider]}`}
          danger
          disabled={onlyWayIn}
          onPress={() => accountActions.disconnect(id)}
        />
      ))}
      {available.map((provider) => (
        <ActionRow
          key={provider}
          label={`Connect ${PROVIDER_NAMES[provider]}`}
          onPress={() => accountActions.connect(provider)}
        />
      ))}
    </Section>
  );
};

const confirmRemovePasskey = (id: string) => {
  Alert.alert(
    'Remove this passkey?',
    "It will no longer sign you in. To clear it from your device too, delete it in your device's password settings.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          accountActions.removePasskey(id).catch(showError);
        },
      },
    ],
  );
};

const addedOn = (createdAt: string) =>
  `Added ${new Date(createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;

/** Ones already saved can be removed from any device, including one that cannot use them. */
const Passkeys = ({ passkeys }: Account) => {
  const { data } = useSignInOptions();
  // The server leaves the list out for an account that cannot have one.
  const available = offersPasskeys(data) && passkeys !== undefined;
  const saved = passkeys ?? [];
  if (!available && saved.length === 0) return null;

  return (
    <Section
      title="Passkeys"
      footer="A passkey signs you in with your face, fingerprint or screen lock, which never leave your device. A passkey may sync to your other devices through your password manager."
    >
      {saved.map(({ id, createdAt }) => (
        <ActionRow
          key={id}
          label="Remove passkey"
          detail={addedOn(createdAt)}
          danger
          onPress={() => {
            confirmRemovePasskey(id);
          }}
        />
      ))}
      {available ? (
        <ActionRow label="Add a passkey" onPress={accountActions.addPasskey} />
      ) : null}
    </Section>
  );
};

const confirmDelete = (hasPasskeys: boolean) => {
  Alert.alert(
    'Delete your account?',
    [
      "This can't be undone. You also leave your group, and reports from this device are removed. Your event registration stays with the organizers.",
      ...(hasPasskeys
        ? [
            'Your passkey will stop working, but stays in your password manager until you delete it there.',
          ]
        : []),
    ].join(' '),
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

const Administration = () => {
  const managesPeople = useManagesPeople();
  const waiting = useWaitingCount();
  if (!managesPeople) return null;

  return (
    <Section title="Administrator">
      <ActionRow
        label="Requests to join"
        {...(waiting > 0 ? { detail: `${waiting} waiting` } : {})}
        opens
        onPress={() => {
          router.push('/account/requests');
        }}
      />
      <ActionRow
        label="People"
        detail="Search accounts and give roles"
        opens
        onPress={() => {
          router.push('/account/people');
        }}
      />
    </Section>
  );
};

const Notifications = ({ notifications }: Account) => {
  const managesPeople = useManagesPeople();
  const { allowed, enable } = useNotifications();
  // An older server has no choices to offer.
  if (!notifications) return null;
  const { news, joinRequests, signUps } = notifications;

  return (
    <Section
      title="Notifications"
      footer={
        managesPeople
          ? 'News and requests to join arrive on your device. New sign-ups arrive by email, as do requests to join when no administrator has notifications on.'
          : 'News from the organizers arrives on your device.'
      }
    >
      <SwitchRow
        label="News"
        value={news}
        onChange={(value) => accountActions.saveNotifications({ news: value })}
      />
      {managesPeople ? (
        <>
          <SwitchRow
            label="Requests to join"
            value={joinRequests}
            onChange={(value) =>
              accountActions.saveNotifications({ joinRequests: value })
            }
          />
          <SwitchRow
            label="New sign-ups"
            value={signUps}
            onChange={(value) =>
              accountActions.saveNotifications({ signUps: value })
            }
          />
        </>
      ) : null}
      {allowed ? null : (
        <ActionRow label="Turn on notifications" onPress={enable} />
      )}
    </Section>
  );
};

const AccountContent = () => {
  const { account, ended, signedIn } = useAccount();

  if (!account && signedIn)
    return (
      <Form>
        <Section title="You're signed in" footer="This needs a signal.">
          <ActionRow label="Load my account" onPress={accountActions.refresh} />
          <ActionRow label="Sign out" onPress={accountActions.signOut} />
        </Section>
      </Form>
    );

  if (!account)
    return (
      <Form>
        <Section footer="The app opens once you've signed in and the organizers have let you in.">
          <Paragraph>
            Sign in to match this device with your Winter Romp registration.
          </Paragraph>
        </Section>
        <SignInChoices />
      </Form>
    );

  return (
    <Form>
      <Section
        title="Email"
        {...(account.email
          ? {}
          : {
              footer:
                'Add the address you registered with to match your registration.',
            })}
      >
        {account.email ? <InfoRow title={account.email} /> : null}
        {ended ? null : (
          <ActionRow
            label={account.email ? 'Change address' : 'Add an address'}
            opens
            onPress={() => {
              router.push('/account/email');
            }}
          />
        )}
      </Section>
      {ended ? null : <Connections {...account} />}
      {ended ? null : <Passkeys {...account} />}
      {ended ? (
        <Section footer="You were signed out after a long time without using your account.">
          <ActionRow label="Sign in again" opens onPress={signIn} />
        </Section>
      ) : null}
      {ended ? null : <MyVehicle {...account} />}
      <Registrations {...account} />
      <Administration />
      {ended ? null : <Notifications {...account} />}
      <Section
        footer={`Deleting your account removes your email address and request. The organizers' registration list is separate, and is deleted from this app on July 1, ${account.year}.`}
      >
        <ActionRow label="Sign out" onPress={accountActions.signOut} />
        {ended ? null : (
          <ActionRow
            label="Delete account"
            danger
            onPress={() => {
              confirmDelete((account.passkeys?.length ?? 0) > 0);
            }}
          />
        )}
      </Section>
    </Form>
  );
};

export default function AccountScreen() {
  return (
    <>
      {/* Android already shows a back arrow here, which does the same. */}
      {Platform.OS === 'android' && router.canGoBack() ? null : (
        <CloseAccountButton />
      )}
      <AccountContent />
    </>
  );
}
