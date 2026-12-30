import { PALETTE } from '@romp/shared';
import type { ReactElement, ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';
import { useTopEdge } from '@/hooks/useTopEdge';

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
  /**
   * Over an upright phone, puts the buttons in a row, which leaves the height to the panel. For a panel someone opened.
   * A docked map takes no notice.
   */
  open?: boolean;
  /** How far up an upright phone's buttons and panel reach from the bottom safe area, in points. */
  onCover?: (height: number) => void;
};

/** Below the top safe area or header, enough to clear the compass and the banners beside it. */
const TOP_CLEAR = 96;
/** The width of three round buttons and the gaps between them. */
const THREE_COLUMNS = 176;
/** The most of the screen an open panel takes, so some map always shows. */
const PANEL_SHARE = 0.6;

export const MapFrame = ({
  map,
  tools,
  panel,
  pinned,
  open = false,
  onCover,
}: Props) => {
  const insets = useSafeAreaInsets();
  const top = useTopEdge();
  const { height } = useWindowDimensions();
  const { tablet, controls } = useLayout();

  if (controls === 'overlay') {
    return (
      <View style={styles.frame}>
        {map}
        <View
          style={[
            styles.overlay,
            styles.bounded,
            { top: top + TOP_CLEAR, bottom: insets.bottom + 12 },
          ]}
          pointerEvents="box-none"
        >
          <View
            style={styles.stack}
            pointerEvents="box-none"
            onLayout={({ nativeEvent }) => {
              onCover?.(Math.round(nativeEvent.layout.height) + 12);
            }}
          >
            <View
              style={open ? styles.toolRow : styles.tools}
              pointerEvents="box-none"
            >
              {tools}
            </View>
            <ScrollView
              style={[styles.scroll, { maxHeight: height * PANEL_SHARE }]}
              contentContainerStyle={styles.stackGap}
              keyboardShouldPersistTaps="handled"
            >
              {panel}
            </ScrollView>
          </View>
        </View>
      </View>
    );
  }

  const beside = controls === 'beside';
  const sideways = beside && !tablet;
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
              // Beside a panel, a small phone has no room for both at full width.
              sideways && { right: insets.right + 12 + THREE_COLUMNS + 10 },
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
            sideways && styles.threeColumns,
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
            paddingTop: beside ? top + 16 : 16,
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
  frame: { flex: 1, backgroundColor: PALETTE.mapBackground.light },
  overlay: { position: 'absolute', left: 12, right: 12, bottom: 12, gap: 10 },
  tools: { alignSelf: 'flex-end', gap: 10 },
  /** Holds the buttons and panel at the bottom, and never lets them past its top. */
  bounded: { justifyContent: 'flex-end' },
  stack: { flexShrink: 1, gap: 10 },
  stackGap: { gap: 10 },
  /** Six buttons just fit across a 375 point phone. A narrower one wraps them. */
  toolRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  /** On a phone on its side, two rows are all that fit under the header. */
  threeColumns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    width: THREE_COLUMNS,
  },
  pinned: {
    position: 'absolute',
    maxWidth: 360,
    alignItems: 'flex-start',
    gap: 10,
  },
  docked: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.paper },
});
