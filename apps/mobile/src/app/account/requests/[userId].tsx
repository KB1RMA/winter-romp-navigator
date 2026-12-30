import { accountActions } from '@/actions/accountActions';
import type { PendingUser } from '@romp/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  Section,
  TextRow,
} from '@/components/form';
import { showError } from '@/components/ui';
import { SignInSection } from '@/components/SignInSection';
import { useAccount } from '@/hooks/useAccount';
import { useAccessRequests, useRegistrations } from '@/hooks/useAccessRequests';
import { attendance } from '@/model/people';
import { findRegistrations } from '@/model/registrationSearch';

/** More than this and it is quicker to type another letter than to scroll. */
const MOST_SHOWN = 15;

const confirm = (
  title: string,
  button: string,
  act: () => Promise<unknown>,
) => {
  Alert.alert(title, undefined, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: button,
      onPress: () => {
        act()
          .then(() => {
            router.back();
          })
          .catch(showError);
      },
    },
  ]);
};

const PickRegistration = ({ userId, name, registeredAs }: PendingUser) => {
  const { data, problem } = useRegistrations();
  const [typed, setTyped] = useState('');
  const found = findRegistrations(data ?? [], typed, registeredAs || name);

  return (
    <Section
      title="Approve with a registration"
      footer={
        problem ??
        (found.length > MOST_SHOWN
          ? `Showing ${MOST_SHOWN} of ${found.length}. Type more to narrow it down.`
          : 'Tap the registration they belong to.')
      }
    >
      <TextRow
        label="Search"
        placeholder="Name, email or vehicle"
        onChangeText={setTyped}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {found.length === 0 ? (
        <Paragraph muted>
          {typed.trim() ? 'No match.' : 'Nobody with a similar name.'}
        </Paragraph>
      ) : (
        found.slice(0, MOST_SHOWN).map((registration) => (
          <ActionRow
            key={registration.id}
            label={registration.name}
            detail={`${registration.vehicle || 'No vehicle'}, party of ${registration.partySize}, ${registration.users.length} signed in`}
            onPress={() => {
              confirm(
                `Approve ${name} with ${registration.name}'s registration?`,
                'Approve',
                () => accountActions.approve(userId, registration.id),
              );
            }}
          />
        ))
      )}
    </Section>
  );
};

export default function RequestScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const { data, problem } = useAccessRequests();
  const { signedIn } = useAccount();
  const request = data?.find((candidate) => candidate.userId === userId);

  if (!signedIn)
    return (
      <Form>
        <SignInSection />
      </Form>
    );
  if (!request)
    return (
      <Form>
        <Section>
          <Paragraph muted>
            {problem ?? (data ? 'This request is gone.' : 'Loading…')}
          </Paragraph>
        </Section>
      </Form>
    );
  const { email, message, status, vehicle } = request;
  const coming = attendance(request);
  // Someone who has signed in and not sent a name goes by their address.
  const name = request.name || (email ?? 'No email address');

  return (
    <Form>
      <Section>
        <InfoRow
          title={name}
          {...(request.name ? { detail: email ?? 'No email address' } : {})}
        />
        {coming ? <InfoRow title={coming} /> : null}
        {vehicle ? <InfoRow title={vehicle} detail="Vehicle" /> : null}
        {message ? <Paragraph>{message}</Paragraph> : null}
        {request.name || status !== 'pending' ? null : (
          <Paragraph muted>
            They have an account, but haven't filled in their profile or asked
            to join yet.
          </Paragraph>
        )}
      </Section>
      <PickRegistration {...request} name={name} />
      <Section
        title="Or"
        footer="Approve without a registration only if the organizers know them. Whoever you approve gets an email and a notification to download the map."
      >
        {status === 'approved' ? null : (
          <ActionRow
            label="Approve without a registration"
            onPress={() => {
              confirm(`Approve ${name}?`, 'Approve', () =>
                accountActions.approve(userId),
              );
            }}
          />
        )}
        {status === 'declined' ? null : (
          <ActionRow
            label="Decline"
            danger
            onPress={() => {
              confirm(`Decline ${name}?`, 'Decline', () =>
                accountActions.decline(userId),
              );
            }}
          />
        )}
      </Section>
    </Form>
  );
}
