import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NextCard, NowCard } from '@/components/DriveCards';
import { DriveMap } from '@/components/DriveMap';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { PracticeBar } from '@/components/PracticeBar';
import { LockedScreen } from '@/components/LockedScreen';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { Button, colors } from '@/components/ui';
import { useLocked } from '@/hooks/useAccount';
import { useDrive } from '@/hooks/useDrive';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';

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
  const { tablet, landscape } = useLayout();
  const { fix, course, where, ahead, current, problem, away, practice } =
    useDrive(practiceTrailId);
  const now = useNow();
  const [following, setFollowing] = useState(true);
  const [showLayers, setShowLayers] = useState(false);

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
            width: (tablet ? 400 : 290) + insets.left,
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
        </ScrollView>
      ) : (
        <View style={{ padding: ahead ? 10 : 0, paddingTop: insets.top + 6 }}>
          {nextCard}
        </View>
      )}
      <View style={{ flex: 1 }}>
        <DriveMap
          following={following}
          fix={fix}
          course={course}
          current={current}
          trailId={where.status === 'on' ? where.trailId : null}
          now={now}
          practiceTrucks={practice?.trucks ?? null}
        />
        {practice ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.practice,
              { top: (landscape ? insets.top : 0) + 10 },
            ]}
          >
            <PracticeBar {...practice} />
          </View>
        ) : (
          <SimulationBanner top={(landscape ? insets.top : 0) + 10} />
        )}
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
          <RoundButton
            icon="layers"
            label="Map layers"
            selected={showLayers}
            onPress={() => {
              setShowLayers(!showLayers);
            }}
          />
          <RoundButton
            icon={following ? 'scan' : 'navigate'}
            label={following ? 'Show the whole event area' : 'Follow my truck'}
            onPress={() => {
              setFollowing(!following);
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
      </View>
      {landscape ? null : (
        <View
          style={{ padding: 10, paddingBottom: insets.bottom + 6, gap: 10 }}
        >
          {nowCard}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.forest },
  practice: { position: 'absolute', left: 10, right: 10 },
  tools: { position: 'absolute', alignItems: 'flex-end', gap: 12 },
});
