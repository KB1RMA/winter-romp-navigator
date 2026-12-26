import { useMapData } from '@/hooks/useMapData';
import { StyleSheet, Text, View } from 'react-native';
import { ElevationChart } from '@/components/ElevationChart';
import { colors } from '@/components/ui';
import { climbOf, endsOf, gradesOf, heightsAlong } from '@/model/hills';

const tens = (feet: number) => String(Math.round(feet / 10) * 10);

/** The whole trail from the side. Drawn the way a one-way trail runs; otherwise it says which end is which. */
export const TrailProfile = ({
  id,
  compact = false,
}: {
  id: string;
  /** Short, to leave room for the map. The steepness stays in words. */
  compact?: boolean;
}) => {
  const { network } = useMapData();
  const trail = network.trails.find((candidate) => candidate.id === id);
  if (!trail) return null;
  const way = trail.oneWay ?? 'forward';
  const heights = heightsAlong(trail, network.profileStep, way);
  if (!heights)
    return <Text style={styles.facts}>No height data for this trail</Text>;
  const { up, down } = climbOf(heights);
  const feet = heights.map((height) => height.feet);
  const steepest = Math.round(Math.max(...gradesOf(heights).map(Math.abs)));
  const [start, finish] = trail.oneWay
    ? ['Start', 'End, going the one-way direction']
    : endsOf(trail.line);
  const climb = `Up about ${tens(up)} ft, down about ${tens(down)} ft`;

  return (
    <View style={styles.profile}>
      <ElevationChart
        heights={heights}
        height={compact ? 40 : 72}
        range={trail.length}
        label={`Heights from ${start} to ${finish}. ${climb}`}
      />
      {compact ? (
        <View style={styles.ends}>
          <Text style={styles.end}>{trail.oneWay ? 'Start' : start}</Text>
          <Text
            style={styles.small}
          >{`Steepest about ${String(steepest)}%`}</Text>
          <Text style={styles.end}>{trail.oneWay ? 'End' : finish}</Text>
        </View>
      ) : (
        <>
          <View style={styles.ends}>
            <Text style={styles.end}>{start}</Text>
            <Text style={styles.end}>{finish}</Text>
          </View>
          <Text style={styles.facts}>
            {`${climb} · Steepest about ${String(steepest)}% · Between ${tens(Math.min(...feet))} and ${tens(Math.max(...feet))} ft high`}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  profile: { gap: 4, marginTop: 6 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  end: { fontSize: 14, fontWeight: '700', color: colors.text },
  facts: {
    fontSize: 16,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  small: { fontSize: 14, color: colors.muted },
});
