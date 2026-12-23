import type { ReactElement, ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';

type Props = {
  map: ReactNode;
  /** Round buttons that stay on the map. */
  tools: ReactNode;
  /**
   * Details and actions: over the map on an upright phone, otherwise docked left of it or below.
   * Null when nothing is selected or open, which gives a docked map the whole screen.
   */
  panel: ReactElement | null;
  /** What stays on a docked map whether or not the panel is open. Not shown over an upright phone. */
  pinned?: ReactNode;
};

export const MapFrame = ({ map, tools, panel, pinned }: Props) => {
  const insets = useSafeAreaInsets();
  const { tablet, controls } = useLayout();

  if (controls === 'overlay') {
    return (
      <View style={styles.frame}>
        {map}
        <View
          style={[styles.overlay, { bottom: insets.bottom + 12 }]}
          pointerEvents="box-none"
        >
          <View style={styles.tools} pointerEvents="box-none">
            {tools}
          </View>
          {panel}
        </View>
      </View>
    );
  }

  const beside = controls === 'beside';
  // With the panel below the map, that panel is what clears the bottom edge.
  const bottom = (beside || !panel ? insets.bottom : 0) + 12;

  return (
    <View style={[styles.frame, beside && { flexDirection: 'row-reverse' }]}>
      <View style={{ flex: 1 }}>
        {map}
        {pinned ? (
          <View
            style={[
              styles.pinned,
              { left: (beside && panel ? 0 : insets.left) + 12, bottom },
            ]}
            pointerEvents="box-none"
          >
            {pinned}
          </View>
        ) : null}
        <View
          style={[
            styles.overlay,
            styles.tools,
            beside && !tablet && styles.twoColumns,
            {
              left: undefined,
              right: insets.right + 12,
              bottom,
            },
          ]}
          pointerEvents="box-none"
        >
          {tools}
        </View>
      </View>
      {panel ? (
        <ScrollView
          style={[
            styles.docked,
            beside
              ? { width: (tablet ? 340 : 280) + insets.left }
              : { maxHeight: '38%' },
          ]}
          contentContainerStyle={{
            gap: 12,
            padding: 16,
            paddingTop: beside ? insets.top + 16 : 16,
            paddingLeft: beside ? insets.left + 16 : 16,
            paddingRight: beside ? 16 : insets.right + 16,
            paddingBottom: insets.bottom + 16,
          }}
        >
          {panel}
        </ScrollView>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#3E4A3C' },
  overlay: { position: 'absolute', left: 12, right: 12, bottom: 12, gap: 10 },
  tools: { alignSelf: 'flex-end', gap: 10 },
  /** One column of round buttons is taller than a phone on its side. */
  twoColumns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    width: 114,
  },
  pinned: {
    position: 'absolute',
    maxWidth: 360,
    alignItems: 'flex-start',
    gap: 10,
  },
  docked: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.paper },
});
