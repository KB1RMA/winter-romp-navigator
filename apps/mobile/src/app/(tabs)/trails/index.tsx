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
import { showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useDriven } from '@/hooks/useDriven';
import { describeDrives } from '@/model/driven';
import { formatMiles, lengthMiles } from '@/model/geo';
import { directionLabels, trailColor, trailWarnings } from '@/model/trailFacts';
import { type ListFilter, type ListSort, listTrails } from '@/model/trailList';
import { trails } from '@/model/trailMap';
import { resolveTrailStyle } from '@/model/trailStyle';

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

const ALL = trails.features.map(({ properties, geometry }) => ({
  ...properties,
  miles: lengthMiles(geometry.coordinates),
}));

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

export default function TrailListScreen() {
  const { drives, hasRecorded } = useDriven();
  const { layers } = useAppState();
  const palette = resolveTrailStyle(layers.trailStyle).colors;
  const [filter, setFilter] = useState<ListFilter>('all');
  const [sort, setSort] = useState<ListSort>('name');
  const listed = listTrails(ALL, drives, filter, sort);
  const driven = ALL.filter(
    ({ id }) => (drives.get(id)?.years.length ?? 0) > 0,
  ).length;

  return (
    <Form>
      <Section
        footer={`You've driven ${String(driven)} of ${String(ALL.length)} trails. Drives are noted in the driving view, or while you share or record, and stay on this phone.`}
      >
        <PickerRow
          label="Show"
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
      {hasRecorded ? (
        <Section>
          <ActionRow label="Forget recorded drives" danger onPress={forget} />
        </Section>
      ) : null}
    </Form>
  );
}
