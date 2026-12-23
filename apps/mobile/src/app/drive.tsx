import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NextCard, NowCard } from '@/components/DriveCards';
import { Compass } from '@/components/Compass';
import { DriveMap } from '@/components/DriveMap';
import {
  DriveReportPanel,
  ObstacleAheadCard,
  type RememberedSpot,
  ReportButton,
} from '@/components/DriveReport';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { PracticeBar } from '@/components/PracticeBar';
import { LockedScreen } from '@/components/LockedScreen';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { Button, colors } from '@/components/ui';
import { useLocked } from '@/hooks/useAccount';
import { useLive } from '@/hooks/liveContext';
import { useDrive } from '@/hooks/useDrive';
import { useDriveView } from '@/hooks/useDriveView';
import { useDriveLayout } from '@/hooks/useDriveLayout';
import { useNow } from '@/hooks/useNow';

/** Meters per second. GPS rarely reports exactly zero. */
const STOPPED_SPEED = 0.7;

/**
 * For a phone or tablet mounted in the truck: what trail this is, and what is coming up.
 *
 * `/drive?practice=<trail id>` drives a made-up truck instead. An unknown id picks a trail.
 */
export default function DriveScreen() {
  const { practice } = useLocalSearchParams<{ practice?: string }>();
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
  const view = useDriveView(fix, current);
  const [showLayers, setShowLayers] = useState(false);
  const [spot, setSpot] = useState<RememberedSpot | null>(null);
  // Without a speed, assume the truck is moving, so nothing invites typing.
  const stopped = current && (fix?.speed ?? Infinity) < STOPPED_SPEED;

  const closeReport = () => {
    setSpot(null);
  };

  const top = (landscape ? insets.top : 0) + 10;

  const nowCard = (
    <>
      <NowCard where={where} ahead={ahead} problem={problem} away={away} />
      {away ? (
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
          onSight={view.onSight}
          fix={fix}
          course={course}
          current={current}
          trailId={where.status === 'on' ? where.trailId : null}
          now={now}
          practiceTrucks={practice?.trucks ?? null}
          onTap={() => {
            setShowLayers(false);
            closeReport();
          }}
        />
        {practice ? null : <SimulationBanner top={top} />}
        <View
          pointerEvents="box-none"
          style={[
            styles.top,
            {
              top: top + (simulating && !practice ? 48 : 0),
              right: (landscape ? insets.right : 0) + 12,
            },
          ]}
        >
          {practice ? (
            <View pointerEvents="box-none" style={{ flex: 1 }}>
              <PracticeBar {...practice} />
            </View>
          ) : null}
          <View style={{ marginLeft: 'auto' }}>
            <Compass
              up={view.up}
              north={view.north}
              course={course}
              current={current}
              tablet={tablet}
              onChange={view.follow}
            />
          </View>
        </View>
        {view.mode === 'looking' ? (
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.back,
              {
                bottom: (landscape ? insets.bottom : 0) + 12,
                minHeight: tablet ? 84 : 68,
              },
              pressed && { opacity: 0.7 },
            ]}
            onPress={view.follow}
          >
            <Ionicons name="navigate" size={28} color={colors.card} />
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
          {showLayers ? (
            <View style={{ width: tablet ? 380 : 300 }}>
              <LayerPicker />
            </View>
          ) : null}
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
            icon={view.mode === 'area' ? 'navigate' : 'scan'}
            label={
              view.mode === 'area'
                ? 'Follow my truck'
                : 'Show the whole event area'
            }
            onPress={view.mode === 'area' ? view.follow : view.showArea}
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
  screen: { flex: 1, backgroundColor: colors.forest },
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
    borderColor: colors.card,
    backgroundColor: colors.forest,
  },
  backLabel: { fontWeight: '800', color: colors.card },
  report: {
    position: 'absolute',
    top: 10,
    left: 12,
    justifyContent: 'flex-end',
  },
  tools: { position: 'absolute', alignItems: 'flex-end', gap: 12 },
});
