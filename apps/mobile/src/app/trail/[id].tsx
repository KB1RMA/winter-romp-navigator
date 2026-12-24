import { RNHostView } from '@expo/ui';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { markDriven } from '@/actions/drivenActions';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
  SwitchRow,
} from '@/components/form';
import { TrailProfile } from '@/components/TrailProfile';
import { useDriven } from '@/hooks/useDriven';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { visitsTo } from '@/model/alongTrail';
import { formatMiles, lengthMiles } from '@/model/geo';
import { obstacleName } from '@/model/obstacles';
import { describeReport } from '@/model/reports';
import {
  describeAdded,
  directionLabels,
  trailWarnings,
} from '@/model/trailFacts';
import { history } from '@/model/trailHistory';
import { type TrailProperties, trails } from '@/model/trailMap';
import { trailNetwork } from '@/model/trailNetwork';

/** How far from a trail's line something on it can be. */
const ON_TRAIL_M = 30;

/** What people reported along this trail, in the order the line passes it. */
const Conditions = ({ id }: { id: string }) => {
  const { obstacles } = useReports();
  const now = useNow();
  const trail = trailNetwork.trails.find((candidate) => candidate.id === id);
  const along = trail
    ? obstacles
        .flatMap((obstacle) =>
          visitsTo(trail, obstacle.point, ON_TRAIL_M)
            .slice(0, 1)
            .map(({ at }) => ({ obstacle, at })),
        )
        .sort((a, b) => a.at - b.at)
    : [];

  return (
    <Section
      title="Conditions and reports"
      footer="Each report is one person's opinion at the time. It never means that a trail is open or safe."
    >
      {along.length === 0 ? (
        <Paragraph muted>Nothing has been reported on this trail.</Paragraph>
      ) : (
        along.map(({ obstacle }) => {
          const [latest] = obstacle.reports;

          return (
            <ActionRow
              key={obstacle.id}
              label={obstacleName(trailNetwork, obstacle)}
              detail={latest ? describeReport(latest, now) : 'No reports yet'}
              opens
              onPress={() => {
                router.push({
                  pathname: '/obstacle/[id]',
                  params: { id: obstacle.id },
                });
              }}
            />
          );
        })
      )}
    </Section>
  );
};

/** A switch for each year there could have been a drive. */
const Driven = ({ id }: { id: string }) => {
  const { drives } = useDriven();
  const now = useNow();
  const drive = drives.get(id);
  const thisYear = new Date(now).getFullYear();
  const first = history[0]?.year ?? thisYear;
  const years = Array.from(
    { length: thisYear - first + 1 },
    (_, index) => thisYear - index,
  );

  return (
    <Section
      title="Years you've driven it"
      footer="A year switches on by itself once this phone's drives cover most of the trail. Switch on earlier years yourself."
    >
      {years.map((year) => {
        const recorded = drive?.recorded.includes(year) ?? false;
        const partly = drive?.partly.includes(year) ?? false;

        return (
          <SwitchRow
            key={year}
            label={`${String(year)}${recorded ? ' · recorded' : partly ? ' · drove part of it' : ''}`}
            value={drive?.years.includes(year) ?? false}
            disabled={recorded}
            onChange={(on) => markDriven(id, year, on)}
          />
        );
      })}
    </Section>
  );
};

const MapHistory = ({ trail }: { trail: TrailProperties }) => {
  const added = describeAdded(trail, history[0]?.year ?? 0);

  return (
    <Section title="On the map">
      {added ? <InfoRow title={added} /> : null}
      {trail.mapYears.length > 1 ? (
        <InfoRow title="Maps with it" detail={trail.mapYears.join(', ')} />
      ) : null}
      {trail.rerouted.length > 0 ? (
        <InfoRow title="Rerouted" detail={trail.rerouted.join(', ')} />
      ) : null}
      {trail.formerNames.length > 0 ? (
        <InfoRow title="Also called" detail={trail.formerNames.join(', ')} />
      ) : null}
    </Section>
  );
};

export default function TrailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = trails.features.find(({ properties }) => properties.id === id);

  if (!found)
    return (
      <Form>
        <Section>
          <Paragraph muted>This trail is not on the map anymore.</Paragraph>
        </Section>
      </Form>
    );
  const { properties: trail, geometry } = found;

  return (
    <>
      <Stack.Screen options={{ title: trail.name }} />
      <Form>
        <Section>
          {trailWarnings(trail).map((warning) => (
            <Paragraph key={warning}>{warning}</Paragraph>
          ))}
          <InfoRow
            title={formatMiles(lengthMiles(geometry.coordinates))}
            detail={
              [directionLabels[trail.direction], trail.difficulty]
                .filter(Boolean)
                .join(' · ') || undefined
            }
          />
          {trail.notes ? <Paragraph>{trail.notes}</Paragraph> : null}
          <RNHostView matchContents={{ vertical: true }}>
            <View>
              <TrailProfile id={trail.id} />
            </View>
          </RNHostView>
        </Section>
        <Section>
          <PrimaryButton
            label="Show on the map"
            onPress={() => {
              router.dismissTo({ pathname: '/', params: { trail: trail.id } });
            }}
          />
        </Section>
        <Section>
          <ActionRow
            label="See it in 3D"
            opens
            onPress={() => {
              router.dismissTo({
                pathname: '/',
                params: { trail: trail.id, view: '3d' },
              });
            }}
          />
        </Section>
        <Conditions id={trail.id} />
        <Driven id={trail.id} />
        <MapHistory trail={trail} />
      </Form>
    </>
  );
}
