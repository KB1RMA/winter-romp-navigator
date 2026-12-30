import { isWaiting, type PendingUser } from '@romp/shared';
import { router } from 'expo-router';
import { CloseButton } from '@/components/CloseButton';
import { ActionRow, Form, Paragraph, Section } from '@/components/form';
import { SignInSection } from '@/components/SignInSection';
import { useAccount } from '@/hooks/useAccount';
import { useAccessRequests } from '@/hooks/useAccessRequests';
import { attendance } from '@/model/people';

const RequestRow = ({
  userId,
  name,
  email,
  message,
  status,
  ...asked
}: PendingUser) => (
  <ActionRow
    label={name || (email ?? 'No email address')}
    detail={
      status === 'pending'
        ? (attendance(asked) ?? message)
        : status === 'approved'
          ? 'Approved'
          : 'Declined'
    }
    opens
    onPress={() => {
      router.push({
        pathname: '/organizer/requests/[userId]',
        params: { userId },
      });
    }}
  />
);

export default function RequestsScreen() {
  const { data, problem } = useAccessRequests();
  const { signedIn } = useAccount();
  const waiting = data?.filter(isWaiting) ?? [];
  const answered = data?.filter(({ status }) => status !== 'pending') ?? [];

  // A tapped notification can arrive after the sign-in has ended.
  if (!signedIn)
    return (
      <>
        <CloseButton />
        <Form>
          <SignInSection />
        </Form>
      </>
    );

  return (
    <>
      <CloseButton />
      <Form>
        <Section
          title="Waiting"
          footer={
            problem ??
            'People appear here once they have filled in their profile. Everyone with an account is under People.'
          }
        >
          {waiting.length === 0 ? (
            <Paragraph muted>
              {data
                ? 'Nobody is waiting.'
                : problem
                  ? 'Not loaded.'
                  : 'Loading…'}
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
    </>
  );
}
