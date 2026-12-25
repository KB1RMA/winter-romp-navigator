import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useState } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeLayers } from '@/actions/mapActions';
import { CornerCompass } from '@/components/Compass';
import { NowCard } from '@/components/DriveCards';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { useMapMarks } from '@/components/mapMarks';
import { MapFrame } from '@/components/MapFrame';
import { PracticeBar } from '@/components/PracticeBar';
import { ReliefDrive } from '@/components/ReliefDrive';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useBackCloses } from '@/hooks/useBackCloses';
import { useDrive } from '@/hooks/useDrive';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import { DEFAULT_HILL_SCALE, nextHillScale } from '@/model/reliefScene';

type Settings = {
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
const useCovered = () => {
  const insets = useSafeAreaInsets();
  const { controls, tablet } = useLayout();

  return {
    top: insets.top,
    right: insets.right + (tablet ? 80 : 60),
    bottom: controls === 'overlay' ? insets.bottom : 0,
    // A panel docked on the left already clears that edge.
    left: controls === 'beside' ? 0 : insets.left,
  };
};

/** Where north is on the screen, for the compass, kept up to date by the 3D map. */
const useNorth = () => {
  const [north] = useState(() => new Animated.Value(0));
  const [tilt] = useState(() => new Animated.Value(0));

  return {
    north,
    tilt,
    onTurn: (bearing: number, pitch: number) => {
      north.setValue(-bearing);
      tilt.setValue(pitch);
    },
  };
};

/**
 * A practice drive in 3D, in demo mode only: `/relief?practice=<trail id>`. Looking around in 3D happens on the map screen.
 */
export default function ReliefScreen() {
  const { practice } = useLocalSearchParams<{ practice?: string }>();
  const { layers, speedStats, demoMode } = useAppState();
  const hillScale = layers.hillScale ?? DEFAULT_HILL_SCALE;
  const [showLayers, setShowLayers] = useState(false);
  useBackCloses(showLayers, () => {
    setShowLayers(false);
  });

  const offered = practice !== undefined && demoMode;

  // Not `Redirect`: replacing this screen would put a second map on top of the one underneath.
  useFocusEffect(
    useCallback(() => {
      if (!offered) router.dismissTo('/');
    }, [offered]),
  );

  if (!offered) return null;

  return (
    <>
      <StatusBar style="light" />
      <Follow
        key={practice}
        practiceTrailId={practice}
        measuring={speedStats}
        layerPicker={
          showLayers ? (
            <LayerPicker view={{ threeD: true, onSwitch: close }} />
          ) : null
        }
        closeMenus={() => {
          setShowLayers(false);
        }}
        tools={
          <>
            <RoundButton
              icon="close"
              label="Close the 3D view"
              onPress={close}
            />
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
                changeLayers({ hillScale: nextHillScale(hillScale) }).catch(
                  showError,
                );
              }}
            />
          </>
        }
      />
    </>
  );
}

const Follow = ({
  practiceTrailId,
  measuring,
  tools,
  layerPicker,
  closeMenus,
}: Settings & { practiceTrailId: string }) => {
  const insets = useSafeAreaInsets();
  const { mapUp } = useAppState();
  const northUp = mapUp === 'north';
  const { north, tilt, onTurn } = useNorth();
  const now = useNow();
  const { fix, course, where, ahead, current, problem, away, practice } =
    useDrive(practiceTrailId);
  const covered = useCovered();
  const marks = useMapMarks({ now, practiceTrucks: practice?.trucks ?? null });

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
              marks={marks}
              northUp={northUp}
              measuring={measuring}
              covered={covered}
              onTap={closeMenus}
              onTurn={onTurn}
            />
            <CornerCompass
              north={north}
              tilt={tilt}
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
