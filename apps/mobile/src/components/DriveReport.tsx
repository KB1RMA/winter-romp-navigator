/**
 * Reporting from the driving view. Put `ReportButton` with the other round buttons,
 * `DriveReportPanel` over the map while a spot is remembered, and `ObstacleAheadCard`
 * under the cards that say where the truck is. None of them ever covers a warning.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { reportActions } from '@/actions/reportActions';
import { conditionStyles, OLD_COLOR } from '@/components/conditionStyles';
import { type Reported, ReportPicker } from '@/components/ReportPicker';
import { Button, colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';
import { useReports } from '@/hooks/useReports';
import { formatAhead } from '@/model/driveText';
import type { LngLat } from '@/model/geo';
import { obstacleAhead, obstacleName } from '@/model/obstacles';
import {
  conditionLabel,
  describeConfirmations,
  describeReport,
  freshness,
} from '@/model/reports';
import type { Whereabouts } from '@/model/trailMatch';
import { trailNetwork } from '@/model/trailNetwork';

/** Where the truck was when the driver tapped Report. */
export type RememberedSpot = { point: LngLat; at: number };

/** Long enough to undo a tap by mistake, then out of the way. */
const SAVED_SHOWN_MS = 15_000;

/** Give it no `spot` while the position is not current: a report must not end up somewhere else. */
export const ReportButton = ({
  spot,
  onPress,
}: {
  spot: LngLat | null;
  onPress: (spot: RememberedSpot) => void;
}) => {
  const { tablet } = useLayout();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Report what the trail is like here"
      accessibilityState={{ disabled: !spot }}
      disabled={!spot}
      onPress={() => {
        if (spot) onPress({ point: spot, at: Date.now() });
      }}
      style={({ pressed }) => [
        styles.button,
        { height: tablet ? 76 : 60, opacity: spot ? (pressed ? 0.7 : 1) : 0.5 },
      ]}
    >
      <Ionicons name="flag" size={tablet ? 32 : 24} color={colors.card} />
      <Text
        maxFontSizeMultiplier={1.2}
        style={[styles.buttonLabel, { fontSize: tablet ? 26 : 19 }]}
      >
        Report
      </Text>
    </Pressable>
  );
};

const Saved = ({
  reported: { id, condition, obstacle },
  stopped,
  onClose,
}: {
  reported: Reported;
  stopped: boolean;
  onClose: () => void;
}) => {
  const { photosWork } = useReports();
  useEffect(() => {
    // Someone who has stopped may still be deciding whether to add a photo.
    if (stopped) return undefined;
    const timer = setTimeout(onClose, SAVED_SHOWN_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [stopped, onClose]);

  const more = photosWork ? 'photo or note' : 'note';

  return (
    <>
      <Text style={styles.title}>
        {`Saved: ${obstacleName(trailNetwork, obstacle)}, ${conditionLabel(condition).toLowerCase()}`}
      </Text>
      {stopped ? (
        <Button
          label={`Add a ${more}`}
          onPress={() => {
            onClose();
            router.push({ pathname: '/report/[id]', params: { id } });
          }}
        />
      ) : (
        <Text
          style={styles.text}
        >{`Add a ${more} once you have stopped.`}</Text>
      )}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button
            label="Undo"
            kind="danger"
            onPress={async () => {
              await reportActions.remove(id);
              onClose();
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button label="Done" kind="secondary" onPress={onClose} />
        </View>
      </View>
    </>
  );
};

/** Two taps from start to finish. Give it a new `key` for each spot. */
export const DriveReportPanel = ({
  spot: { point, at },
  stopped,
  onClose,
}: {
  spot: RememberedSpot;
  /** Only then does it offer anything that takes more than a tap. */
  stopped: boolean;
  onClose: () => void;
}) => {
  const [reported, setReported] = useState<Reported | null>(null);

  return (
    <ScrollView
      style={styles.panel}
      contentContainerStyle={{ padding: 14, gap: 10 }}
    >
      {reported ? (
        <Saved reported={reported} stopped={stopped} onClose={onClose} />
      ) : (
        <>
          <ReportPicker about={{ point }} at={at} onReported={setReported} />
          <Button label="Cancel" kind="secondary" onPress={onClose} />
        </>
      )}
    </ScrollView>
  );
};

/** What someone last said about the next obstacle on this trail. Nothing if nobody did. */
export const ObstacleAheadCard = ({
  where,
  now,
}: {
  where: Whereabouts;
  now: number;
}) => {
  const { tablet } = useLayout();
  const { obstacles } = useReports();
  const ahead = obstacleAhead(trailNetwork, where, obstacles);
  if (!ahead) return null;
  const { obstacle, report, distance } = ahead;
  const old = freshness(report, now) === 'old';
  const { color, icon } = conditionStyles[report.condition];
  const confirmed = describeConfirmations(report, now);
  const line = tablet ? 24 : 18;

  return (
    <View accessible style={styles.card}>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <Ionicons
          name={icon}
          size={tablet ? 40 : 28}
          color={old ? OLD_COLOR : color}
        />
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.2}
          style={{
            flex: 1,
            fontSize: tablet ? 28 : 20,
            fontWeight: '700',
            color: colors.text,
          }}
        >
          {`${obstacleName(trailNetwork, obstacle)} ${distance === 0 ? 'here' : `in ${formatAhead(distance)}`}`}
        </Text>
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        style={{
          fontSize: line,
          fontWeight: '700',
          color: old ? colors.muted : color,
        }}
      >
        {old
          ? describeReport(report, now)
          : `Reported: ${describeReport(report, now)}`}
      </Text>
      {confirmed ? (
        <Text
          maxFontSizeMultiplier={1.2}
          style={{ fontSize: line * 0.85, color: colors.muted }}
        >
          {confirmed}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 38,
    paddingHorizontal: 22,
    backgroundColor: colors.orange,
  },
  buttonLabel: { fontWeight: '800', color: colors.card },
  panel: {
    flexGrow: 0,
    maxHeight: '100%',
    backgroundColor: colors.card,
    borderRadius: 16,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  text: { fontSize: 17, color: colors.text },
  row: { flexDirection: 'row', gap: 10 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
  },
});
