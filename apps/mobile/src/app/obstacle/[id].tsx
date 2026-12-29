import { useMapData } from '@/hooks/useMapData';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Form, Paragraph, PrimaryButton, Section } from '@/components/form';
import { ReportList } from '@/components/ReportList';
import { useReports } from '@/hooks/useReports';
import { mapWarnings, obstacleName } from '@/model/obstacles';

/** A spot someone added. Places on the map have a page of their own, at `/poi/[id]`. */
export default function ObstacleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { find } = useReports();
  const { network } = useMapData();
  const obstacle = find(id);

  if (!obstacle)
    return (
      <Form>
        <Section>
          <Paragraph muted>Nobody reports on this place anymore.</Paragraph>
        </Section>
      </Form>
    );
  const warnings = mapWarnings(network, obstacle.point);

  return (
    <>
      <Stack.Screen options={{ title: obstacleName(network, obstacle) }} />
      <Form>
        <Section
          title="On the map"
          footer="Reports are what one person thought at the time. They never mean that a trail is open or safe, and they don't change what the map or the organizers say."
        >
          {warnings.length === 0 ? (
            <Paragraph muted>The map has no warnings here.</Paragraph>
          ) : (
            warnings.map((warning) => (
              <Paragraph key={warning}>{warning}</Paragraph>
            ))
          )}
        </Section>
        <Section>
          <PrimaryButton
            label="Report what it's like now"
            onPress={() => {
              router.push({
                pathname: '/report/new',
                params: { obstacle: id },
              });
            }}
          />
        </Section>
        <ReportList reports={obstacle.reports} />
      </Form>
    </>
  );
}
