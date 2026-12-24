import { router } from 'expo-router';
import { EventGate } from '@/components/EventGate';
import { ActionRow, Form, Paragraph, Section } from '@/components/form';
import { useAppState } from '@/hooks/useAppState';
import { useNearbyGroups } from '@/hooks/useNearbyGroups';

const NearbyGroups = () => {
  const { result, lookAgain } = useNearbyGroups();
  const { hiddenGroups } = useAppState();
  const groups = (result?.groups ?? []).filter(
    ({ id }) => !hiddenGroups.includes(id),
  );

  return (
    <Form>
      {groups.length ? (
        <Section footer="Someone in the group lets you in.">
          {groups.map(({ id, name, tag }) => (
            <ActionRow
              key={id}
              label={name}
              {...(tag ? { detail: tag } : {})}
              opens
              onPress={() => {
                router.push({ pathname: '/group/ask', params: { id, name } });
              }}
            />
          ))}
        </Section>
      ) : (
        <Section
          title={
            !result
              ? 'Looking around…'
              : result.error
                ? "Couldn't look for groups"
                : 'No groups found'
          }
        >
          <Paragraph muted>
            {result?.error ??
              'Someone in the group needs to turn on “Let people nearby join” in their Group tab. It stays on for 10 minutes.'}
          </Paragraph>
        </Section>
      )}
      <Section>
        <ActionRow label="Look again" disabled={!result} onPress={lookAgain} />
      </Section>
    </Form>
  );
};

export default function NearbyScreen() {
  return (
    <EventGate>
      <NearbyGroups />
    </EventGate>
  );
}
