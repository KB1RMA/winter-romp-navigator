import { StyleSheet, Text, View } from 'react-native';
import { ElevationChart } from '@/components/ElevationChart';
import { colors } from '@/components/ui';
import { formatMiles, lengthMiles } from '@/model/geo';
import { climbOf, endsOf, gradesOf, heightsAlong } from '@/model/hills';
import { type TrailProperties, trails } from '@/model/trailMap';
import { trailNetwork } from '@/model/trailNetwork';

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

const tens = (feet: number) => String(Math.round(feet / 10) * 10);

/** The whole trail from the side. Drawn the way a one-way trail runs; otherwise it says which end is which. */
const Profile = ({ id }: { id: string }) => {
  const trail = trailNetwork.trails.find((candidate) => candidate.id === id);
  if (!trail) return null;
  const way = trail.oneWay ?? 'forward';
  const heights = heightsAlong(trail, trailNetwork.profileStep, way);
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
        height={72}
        range={trail.length}
        label={`Heights from ${start} to ${finish}. ${climb}`}
      />
      <View style={styles.ends}>
        <Text style={styles.end}>{start}</Text>
        <Text style={styles.end}>{finish}</Text>
      </View>
      <Text style={styles.facts}>
        {`${climb} · Steepest about ${String(steepest)}% · Between ${tens(Math.min(...feet))} and ${tens(Math.max(...feet))} ft high`}
      </Text>
    </View>
  );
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
    <Profile id={trail.id} />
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
  profile: { gap: 4, marginTop: 6 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  end: { fontSize: 14, fontWeight: '700', color: colors.text },
  facts: { fontSize: 16, color: colors.muted },
});
