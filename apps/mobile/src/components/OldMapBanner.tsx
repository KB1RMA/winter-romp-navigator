import { RADIUS } from '@romp/shared';
import { StyleSheet, Text, View } from 'react-native';
import { useMapRevisions } from '@/hooks/useMapData';
import { colors } from './ui';

/** Always over a map that is not the latest, so nobody takes its trails and arrows for the current ones. */
export const OldMapBanner = ({ top }: { top: number }) => {
  const { shown, isOld } = useMapRevisions();
  if (!shown || !isOld) return null;

  return (
    <View style={[styles.banner, { top }]} pointerEvents="none">
      <Text maxFontSizeMultiplier={1.2} style={styles.text}>
        {`${shown.name} · not the latest`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: colors.unknown,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: { fontSize: 15, fontWeight: '700', color: colors.text },
});
