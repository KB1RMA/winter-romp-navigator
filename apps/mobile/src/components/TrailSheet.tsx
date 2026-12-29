import { RADIUS } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import { StyleSheet, Text, View } from 'react-native';
import { TrailProfile } from '@/components/TrailProfile';
import { colors } from '@/components/ui';
import { formatMiles, lengthMiles } from '@/model/geo';
import { directionLabels, trailWarnings } from '@/model/trailFacts';
import type { TrailProperties } from '@/model/trailMap';

export const TrailSheet = ({ trail }: { trail: TrailProperties }) => {
  const { trails } = useMapData();
  const line = trails.features.find(
    ({ properties }) => properties.id === trail.id,
  )?.geometry.coordinates;

  return (
    <View style={styles.sheet}>
      <Text style={styles.name}>{trail.name}</Text>
      <Text style={styles.facts}>
        {[
          line ? formatMiles(lengthMiles(line)) : null,
          directionLabels[trail.direction],
          trail.difficulty,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {trailWarnings(trail).map((warning) => (
        <Text key={warning} style={styles.warning}>
          {warning}
        </Text>
      ))}
      {trail.notes ? (
        <Text style={styles.facts} numberOfLines={2}>
          {trail.notes}
        </Text>
      ) : null}
      <TrailProfile id={trail.id} compact />
    </View>
  );
};

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.card,
    borderRadius: RADIUS.card,
    padding: 14,
    gap: 2,
  },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  warning: { fontSize: 16, fontWeight: '700', color: colors.warning },
  facts: {
    fontSize: 16,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
});
