import { placeObstacleId } from '@romp/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  ActionRow,
  Form,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { ReportList } from '@/components/ReportList';
import { useReports } from '@/hooks/useReports';
import { trailsAt } from '@/model/alongTrail';
import { mapWarnings } from '@/model/obstacles';
import { ON_TRAIL_M } from '@/model/pointsOfInterest';
import { trailNetwork } from '@/model/trailNetwork';

/** One point of interest: what the map says about it, and its own conditions and photos. */
export default function PointOfInterestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { points } = useReports();
  const point = points.find(({ placeId }) => placeId === id);

  if (!point)
    return (
      <Form>
        <Section>
          <Paragraph muted>This place is not on the map anymore.</Paragraph>
        </Section>
      </Form>
    );
  const warnings = [
    ...(point.unconfirmed
      ? ['Only on an older map. It may not be there.']
      : []),
    ...mapWarnings(trailNetwork, point.point),
  ];
  const trails = trailsAt(trailNetwork, point.point, ON_TRAIL_M);

  return (
    <>
      <Stack.Screen options={{ title: point.name }} />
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
          {point.notes ? <Paragraph>{point.notes}</Paragraph> : null}
        </Section>
        <Section>
          <PrimaryButton
            label="Report what it's like now"
            onPress={() => {
              router.push({
                pathname: '/report/new',
                params: { obstacle: placeObstacleId(point.placeId) },
              });
            }}
          />
        </Section>
        <Section>
          <ActionRow
            label="Show on the map"
            opens
            onPress={() => {
              router.dismissTo({
                pathname: '/',
                params: { poi: point.placeId },
              });
            }}
          />
        </Section>
        {point.reports.length === 0 ? (
          <Section>
            <Paragraph muted>Nothing has been reported here.</Paragraph>
          </Section>
        ) : (
          <ReportList reports={point.reports} />
        )}
        {trails.length > 0 ? (
          <Section title="Trails here">
            {trails.map((trail) => (
              <ActionRow
                key={trail.id}
                label={trail.name}
                opens
                onPress={() => {
                  router.push({
                    pathname: '/trail/[id]',
                    params: { id: trail.id },
                  });
                }}
              />
            ))}
          </Section>
        ) : null}
      </Form>
    </>
  );
}
