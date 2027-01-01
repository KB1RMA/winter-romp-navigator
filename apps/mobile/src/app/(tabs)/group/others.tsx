import { EventGate } from '@/components/EventGate';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  Section,
} from '@/components/form';
import { askToReportGroup } from '@/components/reportGroup';
import { useAppState } from '@/hooks/useAppState';
import { useLive } from '@/hooks/liveContext';
import { useNow } from '@/hooks/useNow';
import { formatAge } from '@/model/geo';
import { showsGroups } from '@/model/mapLayers';

const OtherGroups = () => {
  const { group, publishedGroups } = useLive();
  const { layers } = useAppState();
  const now = useNow();
  const others = publishedGroups.filter(({ id }) => id !== group?.id);

  return (
    <Form>
      {showsGroups(layers) ? null : (
        <Section>
          <Paragraph muted>
            Other groups are hidden on your map. Turn on “Other groups” in the
            map’s layers to see them there.
          </Paragraph>
        </Section>
      )}
      {others.length === 0 ? (
        <Section title="No other groups">
          <Paragraph muted>
            Groups that share where they are show here.
          </Paragraph>
        </Section>
      ) : (
        others.map(({ id, name, tag, trucks, at, simulated }) => (
          <Section key={id}>
            <InfoRow
              title={name}
              detail={[
                tag,
                `${String(trucks)} ${trucks === 1 ? 'truck' : 'trucks'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
              value={formatAge(at, now)}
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
