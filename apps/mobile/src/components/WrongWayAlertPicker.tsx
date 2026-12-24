import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { changeWrongWayAlert } from '@/actions/warningActions';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import type { WrongWayAlert } from '@/model/wrongWay';

const choices: {
  value: WrongWayAlert;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'sound', label: 'Sound + vibrate', icon: 'volume-high' },
  { value: 'vibrate', label: 'Vibrate only', icon: 'phone-portrait' },
  { value: 'off', label: 'Off', icon: 'notifications-off' },
];

/** No iPad has a vibration motor. */
const cannotVibrate = Platform.OS === 'ios' && Platform.isPad;

/** How this device warns when driving a one-way trail the wrong way. */
export const WrongWayAlertPicker = () => {
  const { wrongWayAlert } = useAppState();

  return (
    <View style={styles.panel}>
      <Text style={styles.label}>Wrong-way warning</Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {choices.map(({ value, label, icon }) => {
          const checked = value === wrongWayAlert;
          const color = checked ? colors.card : colors.forest;

          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked }}
              onPress={() => {
                changeWrongWayAlert(value).catch(showError);
              }}
              style={[
                styles.choice,
                checked && { backgroundColor: colors.forest },
              ]}
            >
              <Ionicons name={icon} size={22} color={color} />
              <Text
                maxFontSizeMultiplier={1.2}
                style={[styles.label, styles.centered, checked && { color }]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {cannotVibrate && wrongWayAlert === 'vibrate' ? (
        <Text style={styles.note}>
          An iPad cannot vibrate, so only the red card will warn.
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 10,
  },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 60,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    padding: 4,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  centered: { textAlign: 'center' },
  note: { fontSize: 13, color: colors.text },
});
