import { EventGate } from '@/components/EventGate';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  Section,
} from '@/components/form';
import { askToReportGroup } from '@/components/reportGroup';
import { useLive } from '@/hooks/liveContext';
import { useNow } from '@/hooks/useNow';
import { describeGroupPosition } from '@/model/sharing';

const OtherGroups = () => {
  const { group, publishedGroups } = useLive();
  const now = useNow();
  const others = publishedGroups.filter(({ id }) => id !== group?.id);

  return (
    <Form>
      {others.length === 0 ? (
        <Section title="No other groups">
          <Paragraph muted>
            Groups that share where they are show here.
          </Paragraph>
        </Section>
      ) : (
        others.map(({ id, name, tag, trucks, at, approximate, simulated }) => (
          <Section key={id}>
            <InfoRow
              title={name}
              detail={[
                tag,
                `${String(trucks)} ${trucks === 1 ? 'truck' : 'trucks'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
              value={describeGroupPosition({ at, approximate }, now)}
            />
            {simulated ? null : (
              <ActionRow
                label="Report and hide"
                danger
                onPress={() => {
                  askToReportGroup({ id, name });
                }}
              />
            )}
          </Section>
        ))
      )}
    </Form>
  );
};

export default function OthersScreen() {
  return (
    <EventGate>
      <OtherGroups />
    </EventGate>
  );
}
