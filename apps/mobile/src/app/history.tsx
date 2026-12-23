import type { CameraRef } from '@maplibre/maplibre-react-native';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CornerCompass } from '@/components/Compass';
import { HistoryMap } from '@/components/HistoryMap';
import { MapFrame } from '@/components/MapFrame';
import { RoundButton } from '@/components/RoundButton';
import { Body, Button, colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';
import { useMapCompass } from '@/hooks/useMapCompass';
import {
  changeColors,
  changeLabels,
  changesIn,
  describeChange,
  history,
  type YearMap,
} from '@/model/trailHistory';

const CHANGES_HEIGHT = 180;
/** The panel floating over the map on an upright phone, with its margins. */
const OVERLAY_HEIGHT = CHANGES_HEIGHT + 110;
/** The years and color key over a docked map. */
const KEY_HEIGHT = 190;

const YearPicker = ({
  selected,
  onSelect,
}: {
  selected: number;
  onSelect: (year: number) => void;
}) => (
  <View style={styles.years}>
    {history.map(({ year }) => (
      <Pressable
        key={year}
        accessibilityRole="button"
        accessibilityState={{ selected: year === selected }}
        onPress={() => {
          onSelect(year);
        }}
        style={[
          styles.year,
          year === selected && { backgroundColor: colors.forest },
        ]}
      >
        <Text
          style={[
            styles.yearLabel,
            year === selected && { color: colors.card },
          ]}
        >
          {year}
        </Text>
      </Pressable>
    ))}
  </View>
);

const Changes = ({ map }: { map: YearMap }) => {
  const changes = changesIn(map);

  if (map.comparedTo === null)
    return <Body muted>The earliest map, so there is nothing to compare.</Body>;

  if (changes.length === 0)
    return <Body muted>No changes from {map.comparedTo}.</Body>;

  return (
    <>
      <Body muted>Changes from {map.comparedTo}</Body>
      {changes.map(({ change, trails }) => (
        <View key={change} style={styles.change}>
          <View
            style={[styles.swatch, { backgroundColor: changeColors[change] }]}
          />
          <View style={{ flex: 1 }}>
            <Body>{changeLabels[change]}</Body>
            {trails.map((trail) => (
              <Body key={trail.id} muted>
                {describeChange(trail)}
              </Body>
            ))}
          </View>
        </View>
      ))}
    </>
  );
};

/** What the colors on the map mean, without the list of trails. */
const ColorKey = ({ map }: { map: YearMap }) => (
  <View style={styles.key}>
    <Body muted>Changes from {map.comparedTo}</Body>
    {changesIn(map).map(({ change }) => (
      <View key={change} style={styles.change}>
        <View
          style={[styles.swatch, { backgroundColor: changeColors[change] }]}
        />
        <Body>{changeLabels[change]}</Body>
      </View>
    ))}
  </View>
);

export default function HistoryScreen() {
  const [year, setYear] = useState(history.at(-1)?.year ?? 0);
  const { controls, tablet } = useLayout();
  const [listing, setListing] = useState(false);
  const cameraRef = useRef<CameraRef>(null);
  const { following, showUser, stopFollowing, compass, onRegionIsChanging } =
    useMapCompass(cameraRef);
  const overlay = controls === 'overlay';
  const map = history.find((candidate) => candidate.year === year);
  if (!map) return null;
  const changed = map.comparedTo !== null && changesIn(map).length > 0;

  return (
    <MapFrame
      map={
        <>
          <HistoryMap
            key={controls}
            map={map}
            covered={overlay ? OVERLAY_HEIGHT : tablet ? KEY_HEIGHT : 0}
            cameraRef={cameraRef}
            gestures={{ compass: false, onRegionIsChanging }}
            showUser={showUser}
            following={following}
            onStopFollowing={stopFollowing}
          />
          <CornerCompass {...compass} />
        </>
      }
      tools={
        <RoundButton
          icon="close"
          label="Back to the live map"
          onPress={() => {
            router.back();
          }}
        />
      }
      pinned={
        <View style={styles.panel}>
          <YearPicker selected={year} onSelect={setYear} />
          {changed ? (
            <>
              <ColorKey map={map} />
              <Button
                label={listing ? 'Hide the list' : 'List changed trails'}
                kind="secondary"
                onPress={() => {
                  setListing(!listing);
                }}
              />
            </>
          ) : (
            <Changes map={map} />
          )}
        </View>
      }
      panel={
        overlay ? (
          <View style={styles.panel}>
            <YearPicker selected={year} onSelect={setYear} />
            <ScrollView
              style={{ maxHeight: CHANGES_HEIGHT }}
              contentContainerStyle={{ gap: 10 }}
            >
              <Changes map={map} />
            </ScrollView>
          </View>
        ) : listing && changed ? (
          <View style={styles.panel}>
            <Changes map={map} />
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  // Wide enough for gloved fingers on every year.
  years: { flexDirection: 'row', gap: 8, minWidth: 280 },
  key: { gap: 4 },
  year: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  change: { flexDirection: 'row', gap: 10 },
  swatch: { width: 14, height: 14, borderRadius: 4, marginTop: 4 },
});
