import { PALETTE, RADIUS } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import { useEffect, useReducer, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { readReliefFile } from '@/actions/reliefActions';
import { LoadingTruck } from '@/components/LoadingTruck';
import ReliefScene from '@/components/ReliefScene';
import { colors } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useCloseUp } from '@/hooks/useCloseUp';
import { useDeviceLoad } from '@/hooks/useDeviceLoad';
import { useLayout } from '@/hooks/useLayout';
import heights from '@/data/heights.json';
import { isSurveyed } from '@/model/heightGrid';
import { showsCloseUp } from '@/model/mapLayers';
import type { MapMarks } from '@/model/mapStyle';
import { addPace, describePace, emptyPaceLog } from '@/model/pace';
import {
  DEFAULT_HILL_SCALE,
  type ReliefCamera,
  type ReliefHit,
  type ReliefTruck,
  type ReliefView,
  type SpherePlace,
} from '@/model/reliefScene';
import type { Trails } from '@/model/trailMap';

type Props = {
  view: ReliefView;
  marks: MapMarks;
  /** Whether the trucks and cabin of the close-up stand on the land. They look like trucks that are there now. */
  standing?: boolean;
  /** Shows frames per second, memory and heat. */
  measuring?: boolean;
  /** Where the stats start, when something else is in the top left corner. */
  statsTop?: number | null;
  /** Starts the stats halfway across, beside something else. */
  statsBeside?: boolean;
  /** Pixels covered by buttons and panels. */
  covered?: { top: number; right: number; bottom: number; left: number };
  /** Goes up each time the view should start over. */
  restarts?: number;
  /** A tap on the land, not a drag. */
  onTap?: (hit: ReliefHit) => void;
  selectedTrailId?: string | null;
  own?: ReliefTruck | null;
  start?: ReliefCamera | null;
  target?: { center: [number, number]; at: number } | null;
  onStopFollowing?: (() => void) | null;
  onSight?: (camera: ReliefCamera) => void;
  /** How far the driver has pinched and tilted away from the start, while following. */
  zoomBy?: number;
  pitchBy?: number;
  onAdjust?: (zoomBy: number, pitchBy: number) => void;
  /** Stay unseen until built, so the flat map underneath shows through. */
  seamless?: boolean;
  onTurn?: (bearing: number, pitch: number) => void;
  /** Goes up each time north should be put back at the top. */
  northings?: number;
  /** Where the sphere that turns the view goes. Without it, there is none. */
  sphere?: SpherePlace | null;
  onSpherePress?: () => void;
};

const NOTHING_COVERED = { top: 0, right: 0, bottom: 0, left: 0 };

/** Whether what the view is about reaches past the lidar, where the ground is drawn level. */
const leavesSurvey = (view: ReliefView, trails: Trails) => {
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
  marks,
  standing = true,
  measuring = false,
  statsTop = null,
  statsBeside = false,
  covered = NOTHING_COVERED,
  restarts = 0,
  onTap,
  selectedTrailId = null,
  own = null,
  start = null,
  target = null,
  onStopFollowing = null,
  onSight,
  zoomBy = 0,
  pitchBy = 0,
  onAdjust,
  seamless = false,
  onTurn,
  northings = 0,
  sphere = null,
  onSpherePress,
}: Props) => {
  const { layers } = useAppState();
  const { builtAt, trails } = useMapData();
  const { closeUp } = useCloseUp();
  const unsurveyed = leavesSurvey(view, trails);
  const { tablet } = useLayout();
  const [starts, setStarts] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [paceLog, logPace] = useReducer(addPace, emptyPaceLog);
  const load = useDeviceLoad(measuring);
  // Expo sends a web view its props as soon as it mounts, which fails if the native view is not
  // made yet, as after a switch that comes from the app's store. A frame later, it is.
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    if (placed) return;
    const frame = requestAnimationFrame(() => {
      setPlaced(true);
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [placed]);

  // A new map builds the scene again, so it is unbuilt until it says otherwise.
  const [builtFrom, setBuiltFrom] = useState(builtAt);

  if (builtFrom !== builtAt) {
    setBuiltFrom(builtAt);
    setPlaced(false);
    setStarts(0);
    setProblem(null);
  }

  return (
    <View style={[styles.frame, seamless && styles.clear]}>
      {placed ? (
        <ReliefScene
          // It reads the map once, so a new one means building it again.
          key={builtAt}
          view={view}
          layers={layers}
          hillScale={layers.hillScale ?? DEFAULT_HILL_SCALE}
          closeUp={
            closeUp && showsCloseUp(layers)
              ? { id: closeUp.id, corners: closeUp.corners }
              : null
          }
          standing={standing && view.kind !== 'follow'}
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
          zoomBy={zoomBy}
          pitchBy={pitchBy}
          onAdjust={(zoom, pitch) => {
            onAdjust?.(zoom, pitch);
          }}
          onTap={(hit) => {
            onTap?.(hit);
          }}
          onTurn={(bearing, pitch) => {
            onTurn?.(bearing, pitch);
          }}
          northings={northings}
          sphere={sphere}
          onSpherePress={() => {
            onSpherePress?.();
          }}
          dom={{
            style: { flex: 1, opacity: seamless && starts === 0 ? 0 : 1 },
            scrollEnabled: false,
            contentInsetAdjustmentBehavior: 'never',
          }}
        />
      ) : null}
      {problem ? (
        <View style={styles.cover}>
          <Text style={styles.message}>
            {`The 3D view could not start. The flat map still works.\n${problem}`}
          </Text>
        </View>
      ) : starts === 0 ? (
        <View
          pointerEvents="none"
          style={seamless ? styles.building : styles.cover}
        >
          <View style={seamless && styles.card}>
            <LoadingTruck />
          </View>
        </View>
      ) : null}
      {unsurveyed || measuring ? (
        <View
          pointerEvents="none"
          style={[
            styles.factsArea,
            {
              top: statsTop ?? covered.top + 10,
              left: statsBeside ? '50%' : covered.left + 10,
              // Clear of the sphere too, even while it is grown.
              right: Math.max(
                covered.right + 10,
                sphere ? sphere.right + sphere.grownSize + 8 : 0,
              ),
            },
          ]}
        >
          <View style={styles.facts}>
            {unsurveyed ? (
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
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: PALETTE.mapBackground.light },
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 30,
    backgroundColor: PALETTE.mapBackground.light,
  },
  message: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.onFill,
    textAlign: 'center',
  },
  clear: { backgroundColor: 'transparent' },
  building: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: 20,
    padding: 16,
    minWidth: 220,
  },
  factsArea: { position: 'absolute' },
  facts: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fact: { fontSize: 14, fontWeight: '600', color: colors.onFill },
});
