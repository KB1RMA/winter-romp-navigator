import { RADIUS } from '@romp/shared';
import { StyleSheet, Text, View } from 'react-native';
import { TrailProfile } from '@/components/TrailProfile';
import { colors } from '@/components/ui';
import { formatMiles, lengthMiles } from '@/model/geo';
import { directionLabels, trailWarnings } from '@/model/trailFacts';
import { type TrailProperties, trails } from '@/model/trailMap';

const trailLength = (id: string) => {
  const trail = trails.features.find(({ properties }) => properties.id === id);

  return trail ? formatMiles(lengthMiles(trail.geometry.coordinates)) : null;
};

export const TrailSheet = ({ trail }: { trail: TrailProperties }) => (
  <View style={styles.sheet}>
    <Text style={styles.name}>{trail.name}</Text>
    <Text style={styles.facts}>
      {[
        trailLength(trail.id),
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
