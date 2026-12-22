import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/ui';
import { formatMiles, lengthMiles } from '@/model/geo';
import { type TrailProperties, trails } from '@/model/trailMap';

const directionLabels: Record<TrailProperties['direction'], string | null> = {
  'one-way': 'One-way',
  mixed: 'One-way in places',
  disputed: 'Direction unconfirmed',
  unmarked: null,
};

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
    {trail.frozenOnly ? (
      <Text style={styles.warning}>Cross only when frozen</Text>
    ) : null}
    {trail.unconfirmed ? (
      <Text
        style={styles.warning}
      >{`Last on the ${trail.lastSeen ?? 2021} map. It may not be open.`}</Text>
    ) : null}
    {trail.notes ? <Text style={styles.facts}>{trail.notes}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 2,
  },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  warning: { fontSize: 16, fontWeight: '700', color: colors.orange },
  facts: { fontSize: 16, color: colors.muted },
});
