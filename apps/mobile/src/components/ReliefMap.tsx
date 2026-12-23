import { useReducer, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { readReliefFile } from '@/actions/reliefActions';
import ReliefScene from '@/components/ReliefScene';
import { colors } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useDeviceLoad } from '@/hooks/useDeviceLoad';
import { useLayout } from '@/hooks/useLayout';
import heights from '@/data/heights.json';
import { isSurveyed } from '@/model/heightGrid';
import { addPace, describePace, emptyPaceLog } from '@/model/pace';
import {
  type HillScale,
  type OtherTruck,
  type ReliefCamera,
  type ReliefHit,
  type ReliefMarks,
  type ReliefTruck,
  type ReliefView,
} from '@/model/reliefScene';
import { trails } from '@/model/trailMap';

type Props = {
  view: ReliefView;
  others?: OtherTruck[];
  hillScale: HillScale;
  /** Shows frames per second, memory and heat. */
  measuring?: boolean;
  /** Pixels covered by buttons and panels. */
  covered?: { top: number; right: number; bottom: number; left: number };
  /** Goes up each time the view should start over. */
  restarts?: number;
  /** A tap on the land, not a drag. */
  onTap?: (hit: ReliefHit) => void;
  selectedTrailId?: string | null;
  own?: ReliefTruck | null;
  marks?: ReliefMarks | null;
  start?: ReliefCamera | null;
  target?: { center: [number, number]; at: number } | null;
  onStopFollowing?: (() => void) | null;
  onSight?: (camera: ReliefCamera) => void;
  /** Stay unseen until built, so the flat map underneath shows through. */
  seamless?: boolean;
  onTurn?: (bearing: number, pitch: number) => void;
  /** Goes up each time north should be put back at the top. */
  northings?: number;
};

const NOTHING_COVERED = { top: 0, right: 0, bottom: 0, left: 0 };
const NOBODY: OtherTruck[] = [];

/** Whether what the view is about reaches past the lidar, where the ground is drawn level. */
const leavesSurvey = (view: ReliefView) => {
  if (view.kind === 'area') return false;
  const points =
    view.kind === 'trail'
      ? trails.features.find(({ properties }) => properties.id === view.trailId)
          ?.geometry.coordinates
      : view.truck && [[view.truck.lon, view.truck.lat] as const];

  return (points ?? []).some((point) => !isSurveyed(heights, point));
};

/** The land in 3D, from bundled files only. See docs/relief-3d.md for why it is a web view. */
export const ReliefMap = ({
  view,
  others = NOBODY,
  hillScale,
  measuring = false,
  covered = NOTHING_COVERED,
  restarts = 0,
  onTap,
  selectedTrailId = null,
  own = null,
  marks = null,
  start = null,
  target = null,
  onStopFollowing = null,
  onSight,
  seamless = false,
  onTurn,
  northings = 0,
}: Props) => {
  const { layers } = useAppState();
  const { tablet } = useLayout();
  const [starts, setStarts] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [paceLog, logPace] = useReducer(addPace, emptyPaceLog);
  const load = useDeviceLoad(measuring);

  return (
    <View style={[styles.frame, seamless && styles.clear]}>
      <ReliefScene
        view={view}
        others={others}
        layers={layers}
        hillScale={hillScale}
        tablet={tablet}
        covered={covered}
        restarts={restarts}
        measuring={measuring}
        readFile={readReliefFile}
        onReady={() => {
          setStarts((count) => count + 1);
          setProblem(null);
        }}
        onProblem={(message) => {
          setProblem(message);
        }}
        onPace={(pace) => {
          logPace(pace);
        }}
        selectedTrailId={selectedTrailId}
        own={own}
        marks={marks}
        start={start}
        target={target}
        onStopFollowing={onStopFollowing}
        onSight={(camera) => {
          onSight?.(camera);
        }}
        onTap={(hit) => {
          onTap?.(hit);
        }}
        onTurn={(bearing, pitch) => {
          onTurn?.(bearing, pitch);
        }}
        northings={northings}
        dom={{
          style: { flex: 1, opacity: seamless && starts === 0 ? 0 : 1 },
          scrollEnabled: false,
          contentInsetAdjustmentBehavior: 'never',
        }}
      />
      {problem ? (
        <View style={styles.cover}>
          <Text style={styles.message}>
            {`The 3D view could not start. The flat map still works.\n${problem}`}
          </Text>
        </View>
      ) : starts === 0 && seamless ? (
        <View pointerEvents="none" style={styles.building}>
          <ActivityIndicator color={colors.card} />
          <Text style={styles.fact}>Building the hills</Text>
        </View>
      ) : starts === 0 ? (
        <View style={styles.cover}>
          <ActivityIndicator size="large" color={colors.card} />
          <Text style={styles.message}>Building the hills</Text>
        </View>
      ) : null}
      {leavesSurvey(view) || measuring ? (
        <View
          pointerEvents="none"
          style={[
            styles.facts,
            { top: covered.top + 10, left: covered.left + 10 },
          ]}
        >
          {leavesSurvey(view) ? (
            <Text maxFontSizeMultiplier={1.3} style={styles.fact}>
              Ground beyond the survey is drawn level
            </Text>
          ) : null}
          {measuring
            ? describePace(paceLog, load, Math.max(starts - 1, 0)).map(
                (line) => (
                  <Text
                    key={line}
                    maxFontSizeMultiplier={1.3}
                    style={styles.fact}
                  >
                    {line}
                  </Text>
                ),
              )
            : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#3E4A3C' },
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 30,
    backgroundColor: '#3E4A3C',
  },
  message: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.card,
    textAlign: 'center',
  },
  clear: { backgroundColor: 'transparent' },
  building: {
    position: 'absolute',
    alignSelf: 'center',
    top: '45%',
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  facts: {
    position: 'absolute',
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fact: { fontSize: 14, fontWeight: '600', color: colors.card },
});
