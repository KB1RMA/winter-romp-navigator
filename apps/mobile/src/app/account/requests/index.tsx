import type { PendingUser } from '@romp/shared';
import { router } from 'expo-router';
import { ActionRow, Form, Paragraph, Section } from '@/components/form';
import { SignInSection } from '@/components/SignInSection';
import { useAccount } from '@/hooks/useAccount';
import { useAccessRequests } from '@/hooks/useAccessRequests';

const RequestRow = ({ userId, name, email, message, status }: PendingUser) => (
  <ActionRow
    label={name || (email ?? 'No email address')}
    detail={
      status === 'pending'
        ? message || (name ? 'No message' : "Hasn't sent a name")
        : status === 'approved'
          ? 'Approved'
          : 'Declined'
    }
    opens
    onPress={() => {
      router.push({
        pathname: '/account/requests/[userId]',
        params: { userId },
      });
    }}
  />
);

export default function RequestsScreen() {
  const { data, problem } = useAccessRequests();
  const { signedIn } = useAccount();
  const waiting = data?.filter(({ status }) => status === 'pending') ?? [];
  const answered = data?.filter(({ status }) => status !== 'pending') ?? [];

  // A tapped notification can arrive after the sign-in has ended.
  if (!signedIn)
    return (
      <Form>
        <SignInSection />
      </Form>
    );

  return (
    <Form>
      <Section title="Waiting" {...(problem ? { footer: problem } : {})}>
        {waiting.length === 0 ? (
          <Paragraph muted>
            {data ? 'Nobody is waiting.' : problem ? 'Not loaded.' : 'Loading…'}
          </Paragraph>
        ) : (
          waiting.map((request) => (
            <RequestRow key={request.userId} {...request} />
          ))
        )}
      </Section>
      {answered.length > 0 ? (
        <Section title="Answered">
          {answered.map((request) => (
            <RequestRow key={request.userId} {...request} />
          ))}
        </Section>
      ) : null}
    </Form>
  );
}
