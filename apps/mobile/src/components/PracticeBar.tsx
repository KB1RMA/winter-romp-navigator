import { RADIUS, TOUCH_TARGET } from '@romp/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { colors, SIMULATED_COLOR } from '@/components/ui';
import type { useDrive } from '@/hooks/useDrive';

type Props = NonNullable<ReturnType<typeof useDrive>['practice']>;

const statusText: Record<Props['status'], string> = {
  driving: 'driving',
  stuck: 'stuck, trying again',
  waiting: 'waiting for the truck ahead',
  finished: 'end of the trail',
};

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

/**
 * Always on screen in a practice drive, so nobody takes it for the real position. It starts small to leave room for
 * the map; tapping it shows the buttons.
 */
export const PracticeBar = ({
  status,
  place,
  count,
  signal,
  faster,
  turnAround,
  toggleSignal,
  toggleSpeed,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <View style={[styles.bar, !open && styles.closed]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Practice drive, not your real position"
        accessibilityHint={open ? 'Hides the controls' : 'Shows the controls'}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.header, pressed && { opacity: 0.7 }]}
        onPress={() => {
          setOpen(!open);
        }}
      >
        <View style={{ flexShrink: 1 }}>
          <Text maxFontSizeMultiplier={1.2} style={styles.title}>
            {open ? 'PRACTICE: not your real position' : 'PRACTICE'}
          </Text>
          {open ? (
            <Text maxFontSizeMultiplier={1.2} style={styles.detail}>
              {`Truck ${String(place)} of ${String(count)}, ${statusText[status]}`}
            </Text>
          ) : null}
        </View>
        <Icon
          name={open ? 'chevronUp' : 'chevronDown'}
          size={24}
          color={colors.onFill}
        />
      </Pressable>
      {open ? (
        <View style={styles.actions}>
          <Action label="Turn around" onPress={turnAround} />
          <Action
            label={signal ? 'Lose GPS' : 'Restore GPS'}
            onPress={toggleSignal}
          />
          <Action label={faster ? 'Slower' : 'Faster'} onPress={toggleSpeed} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: SIMULATED_COLOR,
    borderRadius: RADIUS.card,
    paddingHorizontal: 10,
    maxWidth: 420,
  },
  // Only as wide as the word, so the map around it can be touched.
  closed: { alignSelf: 'flex-start' },
  header: {
    minHeight: TOUCH_TARGET,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { fontSize: 17, fontWeight: '800', color: colors.onFill },
  detail: { fontSize: 15, fontWeight: '600', color: colors.onFill },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  action: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: RADIUS.control,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.onFill,
  },
  actionLabel: { fontSize: 15, fontWeight: '700', color: SIMULATED_COLOR },
});
