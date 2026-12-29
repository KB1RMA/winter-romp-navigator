import { useMapData } from '@/hooks/useMapData';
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
import { reportsPage } from '@/components/reportsPage';
import { TrailProfile } from '@/components/TrailProfile';
import { useDriven } from '@/hooks/useDriven';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { formatMiles, lengthMiles } from '@/model/geo';
import { type Obstacle, obstacleName } from '@/model/obstacles';
import { alongTrail } from '@/model/pointsOfInterest';
import { describeReport } from '@/model/reports';
import {
  describeAdded,
  directionLabels,
  trailWarnings,
} from '@/model/trailFacts';
import type { TrailProperties } from '@/model/trailMap';

const PlaceRow = ({ place, now }: { place: Obstacle; now: number }) => {
  const [latest] = place.reports;
  const { network } = useMapData();

  return (
    <ActionRow
      label={obstacleName(network, place)}
      detail={[
        place.unconfirmed ? 'May not be there' : null,
        latest ? describeReport(latest, now) : 'No reports yet',
      ]
        .filter(Boolean)
        .join(' · ')}
      opens
      onPress={() => {
        router.push(reportsPage(place));
      }}
    />
  );
};

/**
 * What people reported on this trail itself, and the points of interest it passes, each in
 * the order the line reaches them. A point of interest's conditions are its own.
 */
const Conditions = ({ id }: { id: string }) => {
  const { obstacles, points } = useReports();
  const { network } = useMapData();
  const now = useNow();
  const trail = network.trails.find((candidate) => candidate.id === id);
  const spots = trail
    ? alongTrail(
        trail,
        obstacles.filter(({ onMap }) => !onMap),
      )
    : [];
  const passed = trail ? alongTrail(trail, points) : [];
  const reportedNearby = passed.some(({ reports }) => reports.length > 0);
  const footer =
    "Each report is one person's opinion at the time. It never means that a trail is open or safe.";

  return (
    <>
      <Section title="Conditions and reports" footer={footer}>
        {spots.length === 0 ? (
          <Paragraph muted>
            {reportedNearby
              ? 'See the points of interest here: there are reports on them.'
              : 'Nothing has been reported on this trail.'}
          </Paragraph>
        ) : (
          spots.map((spot) => <PlaceRow key={spot.id} place={spot} now={now} />)
        )}
      </Section>
      {passed.length > 0 ? (
        <Section
          title="Points of interest here"
          {...(reportedNearby ? { footer } : {})}
        >
          {passed.map((point) => (
            <PlaceRow key={point.id} place={point} now={now} />
          ))}
        </Section>
      ) : null}
    </>
  );
};

/** A switch for each year there could have been a drive. */
const Driven = ({ id }: { id: string }) => {
  const { drives } = useDriven();
  const { history } = useMapData();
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
  const { history } = useMapData();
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
  const { trails } = useMapData();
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
