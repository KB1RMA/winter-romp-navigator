import { RADIUS } from '@romp/shared';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/ui';
import { useGpsStats } from '@/hooks/useGpsStats';

/** How good this device's positions are, and what they cost. For testing the app itself, like the 3D speed stats. */
export const GpsStats = () => {
  const lines = useGpsStats();

  return (
    <View pointerEvents="none" style={styles.box}>
      {lines.map((line) => (
        <Text key={line} maxFontSizeMultiplier={1.3} style={styles.line}>
          {line}
        </Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: RADIUS.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  line: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: colors.onFill,
  },
});
