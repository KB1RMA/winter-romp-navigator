import { RADIUS } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { reportActions } from '@/actions/reportActions';
import { conditionStyles } from '@/components/conditionStyles';
import { reportsPage } from '@/components/reportsPage';
import { Button, colors } from '@/components/ui';
import {
  MAY_BE_GONE,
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

const Latest = ({ report, now }: { report: ObstacleReport; now: number }) => {
  const old = freshness(report, now) === 'old';
  const confirmed = describeConfirmations(report, now);

  return (
    <>
      <Text
        style={[
          styles.condition,
          {
            color: old ? colors.muted : conditionStyles[report.condition].text,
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
  const { network } = useMapData();

  return (
    <View style={styles.sheet}>
      <Text style={styles.name}>{obstacleName(network, obstacle)}</Text>
      {[
        ...(obstacle.unconfirmed ? [MAY_BE_GONE] : []),
        ...mapWarnings(network, point),
      ].map((warning) => (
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
          <View style={styles.action}>
            <Button
              label="Still like this"
              onPress={() => reportActions.confirm(latest.id)}
            />
          </View>
        ) : null}
        <View style={styles.action}>
          <Button
            label="New report"
            kind={latest ? 'secondary' : 'primary'}
            onPress={() => {
              router.push({
                pathname: '/report/new',
                params: { obstacle: id },
              });
            }}
          />
        </View>
        {latest || obstacle.onMap ? (
          <View style={styles.action}>
            <Button
              label={
                obstacle.reports.length > 1
                  ? `See ${obstacle.reports.length} reports`
                  : obstacle.onMap
                    ? 'Details'
                    : 'More'
              }
              kind="secondary"
              onPress={() => {
                router.push(reportsPage(obstacle));
              }}
            />
          </View>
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
    borderRadius: RADIUS.card,
    padding: 14,
    gap: 4,
  },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  warning: { fontSize: 16, fontWeight: '700', color: colors.warning },
  condition: { fontSize: 19, fontWeight: '800' },
  note: { fontSize: 16, color: colors.text },
  detail: { fontSize: 15, color: colors.muted },
  // Side by side where they fit, so the sheet leaves room for the map.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
  },
  action: { flexGrow: 1, flexBasis: '30%', minWidth: 130 },
});
