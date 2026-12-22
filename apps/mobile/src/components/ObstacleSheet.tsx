import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { reportActions } from '@/actions/reportActions';
import { conditionStyles } from '@/components/conditionStyles';
import { Button, colors } from '@/components/ui';
import {
  mapWarnings,
  type Obstacle,
  obstacleName,
  type ObstacleReport,
} from '@/model/obstacles';
import {
  canConfirm,
  describeConfirmations,
  describeReport,
  freshness,
} from '@/model/reports';
import { trailNetwork } from '@/model/trailNetwork';

const Latest = ({ report, now }: { report: ObstacleReport; now: number }) => {
  const old = freshness(report, now) === 'old';
  const confirmed = describeConfirmations(report, now);

  return (
    <>
      <Text
        style={[
          styles.condition,
          {
            color: old ? colors.muted : conditionStyles[report.condition].color,
          },
        ]}
      >
        {describeReport(report, now)}
      </Text>
      {confirmed ? <Text style={styles.detail}>{confirmed}</Text> : null}
      {report.note ? (
        <Text style={styles.note} numberOfLines={4}>
          {report.note}
        </Text>
      ) : null}
      {report.waiting ? (
        <Text style={styles.detail}>Waiting for signal to send</Text>
      ) : null}
    </>
  );
};

/** An obstacle tapped on the map: what someone last said about it, and what to do. */
export const ObstacleSheet = ({
  obstacle,
  now,
}: {
  obstacle: Obstacle;
  now: number;
}) => {
  const [latest] = obstacle.reports;
  const { id, point } = obstacle;

  return (
    <View style={styles.sheet}>
      <Text style={styles.name}>{obstacleName(trailNetwork, obstacle)}</Text>
      {mapWarnings(trailNetwork, point).map((warning) => (
        <Text key={warning} style={styles.warning}>
          {warning}
        </Text>
      ))}
      {latest ? (
        <Latest report={latest} now={now} />
      ) : (
        <Text style={styles.detail}>No reports yet</Text>
      )}
      <View style={styles.actions}>
        {latest && canConfirm(latest, now) ? (
          <Button
            label="Still like this"
            onPress={() => reportActions.confirm(latest.id)}
          />
        ) : null}
        <Button
          label="Report what it's like now"
          kind={latest ? 'secondary' : 'primary'}
          onPress={() => {
            router.push({ pathname: '/report/new', params: { obstacle: id } });
          }}
        />
        {latest ? (
          <Button
            label={
              obstacle.reports.length > 1
                ? `All ${obstacle.reports.length} reports`
                : 'More about this report'
            }
            kind="secondary"
            onPress={() => {
              router.push({ pathname: '/obstacle/[id]', params: { id } });
            }}
          />
        ) : null}
      </View>
      {latest ? (
        <Text style={styles.detail}>
          One person&apos;s opinion. It doesn&apos;t mean a trail is open or
          safe.
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  warning: { fontSize: 16, fontWeight: '700', color: colors.orange },
  condition: { fontSize: 19, fontWeight: '800' },
  note: { fontSize: 16, color: colors.text },
  detail: { fontSize: 15, color: colors.muted },
  actions: { gap: 8, paddingVertical: 6 },
});
