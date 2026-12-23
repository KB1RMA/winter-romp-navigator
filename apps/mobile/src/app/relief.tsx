import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { type ReactNode, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CornerCompass } from '@/components/Compass';
import { NowCard } from '@/components/DriveCards';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { MapFrame } from '@/components/MapFrame';
import { PracticeBar } from '@/components/PracticeBar';
import { ReliefDrive } from '@/components/ReliefDrive';
import { ReliefMap } from '@/components/ReliefMap';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { TrailSheet } from '@/components/TrailSheet';
import { Body, Button, colors } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useDrive } from '@/hooks/useDrive';
import { useHeading } from '@/hooks/useHeading';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import { type HillScale, nextHillScale } from '@/model/reliefScene';
import { trails } from '@/model/trailMap';

type Settings = {
  hillScale: HillScale;
  measuring: boolean;
  /** Buttons every 3D view has. */
  tools: ReactNode;
  layerPicker: ReactNode;
  closeMenus: () => void;
};

const close = () => {
  // Opened from a link, there is nothing to go back to.
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

/** Pixels the buttons and panels cover, so the land is centered in what is left. */
const useCovered = (panelHeight: number, panelOpen = true) => {
  const insets = useSafeAreaInsets();
  const { controls, tablet } = useLayout();

  return {
    top: insets.top,
    right: insets.right + (tablet ? 80 : 60),
    bottom: controls === 'overlay' ? insets.bottom + panelHeight : 0,
    // A panel docked on the left already clears that edge.
    left: controls === 'beside' && panelOpen ? 0 : insets.left,
  };
};

/** Where north is on the screen, for the compass, kept up to date by the 3D map. */
const useNorth = () => {
  const [north] = useState(() => new Animated.Value(0));

  return {
    north,
    onTurn: (bearing: number) => {
      north.setValue(-bearing);
    },
  };
};

/**
 * The land in 3D.
 *
 * - `/relief`: the whole event area
 * - `/relief?trail=<id>`: one trail
 * - `/relief?follow=truck`: this truck
 * - `/relief?practice=<id>`: a made-up truck on that trail
 */
export default function ReliefScreen() {
  const { trail, follow, practice } = useLocalSearchParams<{
    trail?: string;
    follow?: string;
    practice?: string;
  }>();
  const [hillScale, setHillScale] = useState<HillScale>(2);
  const [measuring, setMeasuring] = useState(false);
  const [showLayers, setShowLayers] = useState(false);

  const settings: Settings = {
    hillScale,
    measuring,
    layerPicker: showLayers ? (
      <LayerPicker view={{ threeD: true, onSwitch: close }} />
    ) : null,
    closeMenus: () => {
      setShowLayers(false);
    },
    tools: (
      <>
        <RoundButton icon="close" label="Close the 3D view" onPress={close} />
        <RoundButton
          icon="layers"
          label="Map layers"
          selected={showLayers}
          onPress={() => {
            setShowLayers(!showLayers);
          }}
        />
        <RoundButton
          icon="trending-up"
          label="Change how tall the hills are drawn"
          onPress={() => {
            setHillScale(nextHillScale(hillScale));
          }}
        />
        <RoundButton
          icon="speedometer"
          label="Show speed and memory"
          selected={measuring}
          onPress={() => {
            setMeasuring(!measuring);
          }}
        />
      </>
    ),
  };

  return (
    <>
      <StatusBar style="light" />
      {practice !== undefined || follow !== undefined ? (
        <Follow
          key={practice ?? ''}
          practiceTrailId={practice ?? null}
          {...settings}
        />
      ) : (
        <Explore trailId={trail ?? null} {...settings} />
      )}
    </>
  );
}

const Explore = ({
  trailId,
  hillScale,
  measuring,
  tools,
  layerPicker,
  closeMenus,
}: Settings & { trailId: string | null }) => {
  const [restarts, setRestarts] = useState(0);
  const trail =
    trails.features.find(({ properties }) => properties.id === trailId)
      ?.properties ?? null;
  const { controls } = useLayout();
  // A docked panel takes land away, so the hint alone doesn't open it.
  const panelOpen =
    controls === 'overlay' || Boolean(layerPicker) || Boolean(trail);
  const covered = useCovered(trail ? 210 : 110, panelOpen);
  const { north, onTurn } = useNorth();
  const [northings, setNorthings] = useState(0);
  const { mapUp } = useAppState();
  const [permission] = Location.useForegroundPermissions();
  const heading = useHeading(Boolean(permission?.granted));

  return (
    <MapFrame
      map={
        <>
          <ReliefMap
            view={
              trail ? { kind: 'trail', trailId: trail.id } : { kind: 'area' }
            }
            hillScale={hillScale}
            measuring={measuring}
            covered={covered}
            restarts={restarts}
            onTap={closeMenus}
            onTurn={onTurn}
            northings={northings}
          />
          <CornerCompass
            north={north}
            {...heading}
            onChange={() => {
              // Heading up means riding along with the truck.
              if (mapUp === 'north') router.setParams({ follow: 'truck' });
              else setNorthings(northings + 1);
            }}
          />
        </>
      }
      tools={
        <>
          {tools}
          <RoundButton
            icon="scan"
            label={trail ? 'Show the whole trail' : 'Show all trails'}
            onPress={() => {
              setRestarts(restarts + 1);
            }}
          />
          <RoundButton
            icon="navigate"
            label="Follow my truck"
            onPress={() => {
              router.setParams({ follow: 'truck' });
            }}
          />
        </>
      }
      panel={
        panelOpen ? (
          <>
            {layerPicker}
            {trail ? (
              <>
                <TrailSheet trail={trail} />
                <Button
                  label="Practice this trail in 3D"
                  kind="secondary"
                  onPress={() => {
                    router.setParams({ practice: trail.id });
                  }}
                />
              </>
            ) : null}
            <View style={styles.legend}>
              <Body muted>
                One finger moves, two turn, zoom and tilt. A yellow ? means the
                direction is not confirmed.
              </Body>
            </View>
          </>
        ) : null
      }
    />
  );
};

const Follow = ({
  practiceTrailId,
  hillScale,
  measuring,
  tools,
  layerPicker,
  closeMenus,
}: Settings & { practiceTrailId: string | null }) => {
  const insets = useSafeAreaInsets();
  const { mapUp } = useAppState();
  const northUp = mapUp === 'north';
  const { north, onTurn } = useNorth();
  const now = useNow();
  const { fix, course, where, ahead, current, problem, away, practice } =
    useDrive(practiceTrailId);
  const covered = useCovered(0);

  return (
    <>
      <KeepScreenOn />
      <MapFrame
        map={
          <>
            <ReliefDrive
              fix={fix}
              course={course}
              current={current}
              trailId={where.status === 'on' ? where.trailId : null}
              now={now}
              practiceTrucks={practice?.trucks ?? null}
              northUp={northUp}
              hillScale={hillScale}
              measuring={measuring}
              covered={covered}
              onTap={closeMenus}
              onTurn={onTurn}
            />
            <CornerCompass
              north={north}
              course={course}
              current={current}
              onChange={() => undefined}
            />
            {practice ? null : <SimulationBanner top={insets.top + 52} />}
          </>
        }
        tools={tools}
        panel={
          <>
            {layerPicker}
            {practice ? <PracticeBar {...practice} /> : null}
            <NowCard
              where={where}
              ahead={ahead}
              problem={problem}
              away={away}
            />
          </>
        }
      />
    </>
  );
};

const styles = StyleSheet.create({
  legend: { backgroundColor: colors.card, borderRadius: 14, padding: 12 },
});
