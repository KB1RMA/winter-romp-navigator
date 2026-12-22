import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';

type Props = {
  map: ReactNode;
  /** Round buttons that stay on the map. */
  tools: ReactNode;
  /** Details and actions: over the map on an upright phone, otherwise docked next to it. */
  panel: ReactNode;
};

export const MapFrame = ({ map, tools, panel }: Props) => {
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

  return (
    <View style={[styles.frame, beside && { flexDirection: 'row' }]}>
      <View style={{ flex: 1 }}>
        {map}
        <View
          style={[
            styles.overlay,
            styles.tools,
            beside && !tablet && styles.twoColumns,
            { left: undefined, bottom: (beside ? insets.bottom : 0) + 12 },
          ]}
          pointerEvents="box-none"
        >
          {tools}
        </View>
      </View>
      <ScrollView
        style={[
          styles.docked,
          beside
            ? { width: (tablet ? 340 : 280) + insets.right }
            : { maxHeight: '38%' },
        ]}
        contentContainerStyle={{
          gap: 12,
          padding: 16,
          paddingTop: beside ? insets.top + 16 : 16,
          paddingRight: insets.right + 16,
          paddingBottom: insets.bottom + 16,
        }}
      >
        {panel}
      </ScrollView>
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
  docked: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.paper },
});
