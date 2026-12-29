import { StyleSheet, Text, View } from 'react-native';
import { useLive } from '@/hooks/liveContext';
import { colors, SIMULATED_COLOR } from './ui';

/** Always over the map during a simulation, so nobody takes the trucks for real ones. */
export const SimulationBanner = ({ top }: { top: number }) => {
  const { simulating } = useLive();
  if (!simulating) return null;

  return (
    <View style={[styles.banner, { top }]} pointerEvents="none">
      <Text maxFontSizeMultiplier={1.2} style={styles.text}>
        SIMULATION · purple trucks aren&apos;t real
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: SIMULATED_COLOR,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: { fontSize: 15, fontWeight: '700', color: colors.onFill },
});
