import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeLayers } from '@/actions/mapActions';
import { NextCard, NowCard } from '@/components/DriveCards';
import { Compass } from '@/components/Compass';
import { DriveMap } from '@/components/DriveMap';
import {
  DriveReportPanel,
  ObstacleAheadCard,
  type RememberedSpot,
  ReportButton,
} from '@/components/DriveReport';
import { GpsStats } from '@/components/GpsStats';
import { Icon } from '@/components/Icon';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { PracticeBar } from '@/components/PracticeBar';
import { LockedScreen } from '@/components/LockedScreen';
import { useMapMarks } from '@/components/mapMarks';
import { ReliefDrive } from '@/components/ReliefDrive';
import { RoundButton } from '@/components/RoundButton';
import { OldMapBanner } from '@/components/OldMapBanner';
import { SimulationBanner } from '@/components/SimulationBanner';
import {
  Button,
  colors,
  pressedStyle,
  ripple,
  showError,
} from '@/components/ui';
import { useLocked } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';
import { useBackCloses } from '@/hooks/useBackCloses';
import { useLive } from '@/hooks/liveContext';
import { useDrive } from '@/hooks/useDrive';
import { useDriveNotice } from '@/hooks/useDriveNotice';
import { useDriveView } from '@/hooks/useDriveView';
import { useDriveLayout } from '@/hooks/useDriveLayout';
import { useForeground } from '@/hooks/useForeground';
import { useNow } from '@/hooks/useNow';
import { useWrongWayAlert } from '@/hooks/useWrongWayAlert';
import { isWrongWay } from '@/model/wrongWay';

/** Meters per second. GPS rarely reports exactly zero. */
const STOPPED_SPEED = 0.7;

/**
 * For a phone or tablet mounted in the truck: what trail this is, and what is coming up.
 *
 * `/drive?practice=<trail id>` drives a made-up truck instead, in demo mode only. An unknown id picks a trail.
 */
export default function DriveScreen() {
  const params = useLocalSearchParams<{ practice?: string }>();
  const { demoMode } = useAppState();
  const practice = demoMode ? params.practice : undefined;
  const locked = useLocked();
  if (locked) return <LockedScreen />;

  // Real and practice drives share nothing, so switching starts over.
  return <Drive key={practice ?? ''} practiceTrailId={practice ?? null} />;
}

const Drive = ({ practiceTrailId }: { practiceTrailId: string | null }) => {
  const insets = useSafeAreaInsets();
  const { tablet, landscape, column } = useDriveLayout();
  const { simulating } = useLive();
  const { fix, course, where, ahead, current, problem, away, practice } =
    useDrive(practiceTrailId);
  const now = useNow();
  const marks = useMapMarks({ now, practiceTrucks: practice?.trucks ?? null });
  // One choice of flat or 3D for the map and the driving view.
  const { layers, speedStats, gpsStats, driveNoticeSeen, demoMode } =
    useAppState();
  /** How far down the banners and GPS stats reach, so the 3D stats start below them. */
  const [bannersHeight, setBannersHeight] = useState(0);
  useDriveNotice(driveNoticeSeen);
  const threeD = Boolean(layers.threeD);
  /** How far the 3D camera leans over the land, for the compass. */
  const [tilt] = useState(() => new Animated.Value(0));
  /** Goes up to fit the whole area in 3D again. */
  const [restarts, setRestarts] = useState(0);
  const view = useDriveView(fix);
  // Also while another screen, such as the trail style, covers this one: the truck is still moving.
  const foreground = useForeground();
  useWrongWayAlert(foreground && isWrongWay(ahead?.direction ?? null, current));
  const [showLayers, setShowLayers] = useState(false);
  const [spot, setSpot] = useState<RememberedSpot | null>(null);
  useBackCloses(showLayers || spot !== null, () => {
    if (showLayers) setShowLayers(false);
    else setSpot(null);
  });
  // Without a speed, assume the truck is moving, so nothing invites typing.
  const stopped = current && (fix?.speed ?? Infinity) < STOPPED_SPEED;

  const closeReport = () => {
    setSpot(null);
  };

  const top = (landscape ? insets.top : 0) + 10;
  const bannersTop = top + (simulating && !practice ? 48 : 0);
  // A practice drive never asks for the real position.
  const showGps = gpsStats && !practice;

  const switchView = () => {
    if (threeD) view.faceFlat();
    changeLayers({ threeD: !threeD }).catch(showError);
  };

  const closeMenus = () => {
    setShowLayers(false);
    closeReport();
  };

  const nowCard = (
    <>
      <NowCard where={where} ahead={ahead} problem={problem} away={away} />
      {away && demoMode ? (
        <Button
          label="Try a practice drive"
          kind="secondary"
          onPress={() => {
            router.setParams({ practice: 'any' });
          }}
        />
      ) : null}
    </>
  );
  const nextCard = <NextCard ahead={ahead} />;
  const obstacleCard = <ObstacleAheadCard where={where} now={now} />;

  return (
    <View
      style={[styles.screen, { flexDirection: landscape ? 'row' : 'column' }]}
    >
      <KeepScreenOn />
      <StatusBar style="light" />
      {landscape ? (
        <ScrollView
          style={{
            flexGrow: 0,
            width: column + insets.left,
          }}
          contentContainerStyle={{
            gap: 10,
            padding: 10,
            paddingTop: Math.max(insets.top, 10),
            paddingLeft: insets.left + 10,
            paddingBottom: insets.bottom + 10,
          }}
        >
          {nowCard}
          {nextCard}
          {obstacleCard}
        </ScrollView>
      ) : (
        <View style={{ padding: ahead ? 10 : 0, paddingTop: insets.top + 6 }}>
          {nextCard}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <DriveMap
          mode={view.mode}
          zoom={view.zoom}
          up={view.up}
          pitch={view.pitch}
          adjusted={view.adjusted}
          steering={view.steering}
          touches={view.touches}
          // The flat map under the 3D one must not turn the compass.
          onSight={threeD ? () => undefined : view.onSight}
          fix={fix}
          course={course}
          current={current}
          trailId={where.status === 'on' ? where.trailId : null}
          marks={marks}
          onTap={closeMenus}
        />
        {/* Over the flat map, which shows until the hills are built. */}
        {threeD ? (
          <View style={StyleSheet.absoluteFill}>
            <ReliefDrive
              seamless
              mode={view.mode}
              restarts={restarts}
              fix={fix}
              course={course}
              current={current}
              trailId={where.status === 'on' ? where.trailId : null}
              marks={marks}
              northUp={view.up === 'north'}
              measuring={speedStats}
              statsTop={showGps ? bannersTop + bannersHeight + 8 : null}
              covered={{
                top: top + (practice || simulating ? 56 : 0),
                right: (landscape ? insets.right : 0) + (tablet ? 80 : 64),
                bottom: landscape ? insets.bottom : 0,
                left: 0,
              }}
              zoomBy={view.zoomBy}
              pitchBy={view.pitchBy}
              onStopFollowing={view.look}
              onAdjust={view.adjust}
              onTap={closeMenus}
              onTurn={(bearing, pitch) => {
                view.north.setValue(-bearing);
                tilt.setValue(pitch);
              }}
            />
          </View>
        ) : null}
        {practice ? null : <SimulationBanner top={top} />}
        <View
          pointerEvents="box-none"
          style={[
            styles.top,
            {
              top: bannersTop,
              right: (landscape ? insets.right : 0) + 12,
            },
          ]}
        >
          <View
            pointerEvents="box-none"
            style={{ flex: 1, gap: 8 }}
            onLayout={({ nativeEvent }) => {
              setBannersHeight(Math.round(nativeEvent.layout.height));
            }}
          >
            {practice ? <PracticeBar {...practice} /> : null}
            <OldMapBanner />
            {showGps ? <GpsStats /> : null}
          </View>
          <View>
            <Compass
              up={view.up}
              north={view.north}
              {...(threeD ? { tilt } : {})}
              course={course}
              current={current}
              tablet={tablet}
              onChange={view.follow}
            />
          </View>
        </View>
        {view.moved ? (
          <Pressable
            accessibilityRole="button"
            android_ripple={ripple}
            style={({ pressed }) => [
              styles.back,
              {
                bottom: (landscape ? insets.bottom : 0) + 12,
                minHeight: tablet ? 84 : 68,
              },
              pressed && pressedStyle,
            ]}
            onPress={view.restore}
          >
            <Icon name="navigate" size={28} color={colors.onFill} />
            <Text
              maxFontSizeMultiplier={1.3}
              style={[styles.backLabel, { fontSize: tablet ? 26 : 20 }]}
            >
              Back to my truck
            </Text>
          </Pressable>
        ) : null}
        <View
          pointerEvents="box-none"
          style={[
            styles.tools,
            {
              right: (landscape ? insets.right : 0) + 12,
              bottom: (landscape ? insets.bottom : 0) + 12,
            },
          ]}
        >
          {practice ? null : (
            <ReportButton
              spot={fix && current ? [fix.lon, fix.lat] : null}
              onPress={setSpot}
            />
          )}
          <RoundButton
            icon="layers"
            label="Map layers"
            selected={showLayers}
            onPress={() => {
              setShowLayers(!showLayers);
            }}
          />
          <RoundButton
            icon={view.mode === 'area' ? 'navigate' : 'area'}
            label={
              view.mode === 'area'
                ? 'Follow my truck'
                : 'Show the whole event area'
            }
            onPress={() => {
              if (view.mode === 'area') view.follow();
              else {
                setRestarts(restarts + 1);
                view.showArea();
              }
            }}
          />
          <RoundButton
            icon="close"
            label="Close the driving view"
            onPress={() => {
              // Opened from a link, there is nothing to go back to.
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
          />
        </View>
        {showLayers ? (
          // Beside the buttons and scrolling, so it fits a phone held sideways.
          <View
            pointerEvents="box-none"
            style={[
              styles.layers,
              {
                right: (landscape ? insets.right : 0) + (tablet ? 92 : 76),
                bottom: (landscape ? insets.bottom : 0) + 12,
              },
            ]}
          >
            <ScrollView
              style={styles.picker}
              contentContainerStyle={{ gap: 8 }}
            >
              <LayerPicker
                view={{
                  threeD,
                  onSwitch: switchView,
                }}
              />
            </ScrollView>
          </View>
        ) : null}
        {spot ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.report,
              {
                right: (landscape ? insets.right : 0) + 12,
                bottom: (landscape ? insets.bottom : 0) + 12,
              },
            ]}
          >
            <DriveReportPanel
              key={spot.at}
              spot={spot}
              stopped={stopped}
              onClose={closeReport}
            />
          </View>
        ) : null}
      </View>
      {landscape ? null : (
        <View
          style={{ padding: 10, paddingBottom: insets.bottom + 6, gap: 10 }}
        >
          {nowCard}
          {obstacleCard}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.driveFrame },
  top: { position: 'absolute', left: 10, flexDirection: 'row', gap: 10 },
  back: {
    position: 'absolute',
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 22,
    borderRadius: 42,
    borderWidth: 3,
    overflow: 'hidden',
    borderColor: colors.onFill,
    backgroundColor: colors.forest,
  },
  backLabel: { fontWeight: '800', color: colors.onFill },
  report: {
    position: 'absolute',
    top: 10,
    left: 12,
    justifyContent: 'flex-end',
  },
  tools: { position: 'absolute', alignItems: 'flex-end', gap: 12 },
  layers: {
    position: 'absolute',
    top: 10,
    left: 12,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  picker: { flexGrow: 0, width: '100%', maxWidth: 380 },
});
