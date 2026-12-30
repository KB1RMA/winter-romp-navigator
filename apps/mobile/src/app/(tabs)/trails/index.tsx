import { useMapData } from '@/hooks/useMapData';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { forgetRecordedDrives } from '@/actions/drivenActions';
import {
  ActionRow,
  Form,
  Paragraph,
  PickerRow,
  Section,
} from '@/components/form';
import { MapDownloadPrompt } from '@/components/MapDownloadPrompt';
import { reportsPage } from '@/components/reportsPage';
import { TabHeader } from '@/components/TabHeader';
import { showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useDriven } from '@/hooks/useDriven';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { describeDrives } from '@/model/driven';
import { trailsAt } from '@/model/alongTrail';
import { formatMiles, lengthMiles } from '@/model/geo';
import { ON_TRAIL_M } from '@/model/pointsOfInterest';
import { directionLabels, trailColor, trailWarnings } from '@/model/trailFacts';
import { describeReport } from '@/model/reports';
import { type ListFilter, type ListSort, listTrails } from '@/model/trailList';
import { resolveTrailStyle } from '@/model/trailStyle';

type Kind = 'both' | 'trails' | 'points';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'both', label: 'Everything' },
  { value: 'trails', label: 'Trails' },
  { value: 'points', label: 'Points of interest' },
];
const FILTERS: { value: ListFilter; label: string }[] = [
  { value: 'all', label: 'All trails' },
  { value: 'driven', label: 'Driven' },
  { value: 'not-driven', label: 'Not driven' },
];
const SORTS: { value: ListSort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'newest', label: 'Newest on the map' },
  { value: 'longest', label: 'Longest' },
];

const forget = () => {
  Alert.alert(
    'Forget recorded drives?',
    'This clears where this phone has driven. Years you switched on yourself and your saved tracks stay.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Forget',
        style: 'destructive',
        onPress: () => {
          forgetRecordedDrives().catch(showError);
        },
      },
    ],
  );
};

/** The named places, each with what was last said about it. */
const PointsOfInterest = () => {
  const { points } = useReports();
  const { network } = useMapData();
  const now = useNow();

  return (
    <Section title="Points of interest">
      {points.map((point) => {
        const [latest] = point.reports;

        return (
          <ActionRow
            key={point.id}
            label={point.name}
            compact
            detail={[
              point.unconfirmed ? 'May not be there' : null,
              latest ? describeReport(latest, now) : 'No reports yet',
              ...trailsAt(network, point.point, ON_TRAIL_M)
                .slice(0, 1)
                .map(({ name }) => `On ${name}`),
            ]
              .filter(Boolean)
              .join(' · ')}
            opens
            onPress={() => {
              router.push(reportsPage(point));
            }}
          />
        );
      })}
    </Section>
  );
};

export default function TrailListScreen() {
  const { drives, hasRecorded } = useDriven();
  const { builtAt, trails } = useMapData();
  const all = trails.features.map(({ properties, geometry }) => ({
    ...properties,
    miles: lengthMiles(geometry.coordinates),
  }));
  const { layers } = useAppState();
  const palette = resolveTrailStyle(layers.trailStyle).colors;
  const [kind, setKind] = useState<Kind>('both');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [sort, setSort] = useState<ListSort>('name');
  const listed = listTrails(all, drives, filter, sort);
  const driven = all.filter(
    ({ id }) => (drives.get(id)?.years.length ?? 0) > 0,
  ).length;

  // An empty list would read as though there were no trails out there.
  if (builtAt === null)
    return (
      <>
        <TabHeader />
        <Form>
          <MapDownloadPrompt />
        </Form>
      </>
    );

  return (
    <>
      <TabHeader />
      <Form>
        <Section>
          <PickerRow
            label="Show"
            value={kind}
            options={KINDS}
            onChange={setKind}
          />
        </Section>
        {kind === 'trails' ? null : <PointsOfInterest />}
        {kind === 'points' ? null : (
          <>
            <Section
              title="Trails"
              footer={`You've driven ${String(driven)} of ${String(all.length)} trails. Drives are noted in the driving view, or while you share or record, and stay on this phone.`}
            >
              <PickerRow
                label="Driven"
                value={filter}
                options={FILTERS}
                onChange={setFilter}
              />
              <PickerRow
                label="Sort by"
                value={sort}
                options={SORTS}
                onChange={setSort}
              />
            </Section>
            <Section>
              {listed.length === 0 ? (
                <Paragraph muted>No trails to show.</Paragraph>
              ) : (
                listed.map((trail) => {
                  const drive = drives.get(trail.id);

                  return (
                    <ActionRow
                      key={trail.id}
                      label={trail.name}
                      compact
                      swatch={trailColor(trail, palette)}
                      detail={[
                        ...trailWarnings(trail),
                        formatMiles(trail.miles),
                        directionLabels[trail.direction],
                        trail.difficulty,
                        drive && drive.years.length + drive.partly.length > 0
                          ? describeDrives(drive)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      opens
                      onPress={() => {
                        router.push({
                          pathname: '/trail/[id]',
                          params: { id: trail.id },
                        });
                      }}
                    />
                  );
                })
              )}
            </Section>
          </>
        )}
        {hasRecorded && kind !== 'points' ? (
          <Section>
            <ActionRow label="Forget recorded drives" danger onPress={forget} />
          </Section>
        ) : null}
      </Form>
    </>
  );
}
