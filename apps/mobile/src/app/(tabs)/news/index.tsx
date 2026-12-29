import { router } from 'expo-router';
import { EventGate } from '@/components/EventGate';
import { ActionRow, Form, Paragraph, Section } from '@/components/form';
import { AccountButton } from '@/components/HeaderButtons';
import { useLive } from '@/hooks/liveContext';
import { useWaitingCount } from '@/hooks/useAccessRequests';
import { useNotifications } from '@/hooks/useNotifications';
import { useOrganizer } from '@/hooks/useOrganizer';
import { waitingLabel } from '@/model/people';

const formatTime = (at: number) =>
  new Date(at).toLocaleString([], {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

const NewsContent = () => {
  const { announcements } = useLive();
  const { allowed, enable } = useNotifications();
  const { token } = useOrganizer();
  const waiting = useWaitingCount();

  return (
    <Form>
      {waiting > 0 ? (
        <Section>
          <ActionRow
            label={waitingLabel(waiting)}
            opens
            onPress={() => {
              router.push('/account/requests', { withAnchor: true });
            }}
          />
        </Section>
      ) : null}
      {allowed ? null : (
        <Section footer="Announcements from the organizers, as they happen.">
          <ActionRow label="Turn on notifications" onPress={enable} />
        </Section>
      )}
      {announcements.length === 0 ? (
        <Section title="No announcements yet">
          <Paragraph muted>Updates from the organizers show up here.</Paragraph>
        </Section>
      ) : (
        announcements.map(({ id, title, body, createdAt }) => (
          <Section key={id} title={title} footer={formatTime(createdAt)}>
            <Paragraph>{body || title}</Paragraph>
          </Section>
        ))
      )}
      {token ? (
        <Section>
          <ActionRow
            label="Organizer tools"
            opens
            onPress={() => {
              router.push('/news/organizer');
            }}
          />
        </Section>
      ) : null}
    </Form>
  );
};

export default function NewsScreen() {
  return (
    <>
      <AccountButton />
      <EventGate>
        <NewsContent />
      </EventGate>
    </>
  );
}
