import { RADIUS } from '@romp/shared';
import { StyleSheet, Text, View } from 'react-native';
import { useMapRevisions } from '@/hooks/useMapData';
import { colors } from './ui';

/**
 * Always over a map that is not the latest, so nobody takes its trails and arrows for the current ones.
 * Place it where nothing can cover it. A long name goes on to a second line.
 */
export const OldMapBanner = () => {
  const { shown, isOld } = useMapRevisions();
  if (!shown || !isOld) return null;

  return (
    <View style={styles.banner} pointerEvents="none">
      <Text maxFontSizeMultiplier={1.2} numberOfLines={2} style={styles.text}>
        {`Not the latest map · ${shown.name}`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'center',
    backgroundColor: colors.unknown,
    borderRadius: RADIUS.control,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
});
