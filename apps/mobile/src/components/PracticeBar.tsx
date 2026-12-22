import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/ui';
import type { useDrive } from '@/hooks/useDrive';

type Props = NonNullable<ReturnType<typeof useDrive>['practice']>;

const PRACTICE_COLOR = '#5F3DC4';

const Action = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
  >
    <Text maxFontSizeMultiplier={1.2} style={styles.actionLabel}>
      {label}
    </Text>
  </Pressable>
);

/** Always on screen in a practice drive, so nobody takes it for the real position. */
export const PracticeBar = ({
  finished,
  signal,
  turnAround,
  toggleSignal,
}: Props) => (
  <View style={styles.bar}>
    <Text maxFontSizeMultiplier={1.2} style={styles.title}>
      {finished
        ? 'PRACTICE: end of the trail'
        : 'PRACTICE: not your real position'}
    </Text>
    <View style={styles.actions}>
      <Action label="Turn around" onPress={turnAround} />
      <Action
        label={signal ? 'Lose GPS' : 'Restore GPS'}
        onPress={toggleSignal}
      />
    </View>
  </View>
);

const styles = StyleSheet.create({
  bar: {
    backgroundColor: PRACTICE_COLOR,
    borderRadius: 14,
    padding: 10,
    maxWidth: 420,
    gap: 2,
  },
  title: { fontSize: 17, fontWeight: '800', color: colors.card },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  action: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  actionLabel: { fontSize: 16, fontWeight: '700', color: PRACTICE_COLOR },
});
