import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { colors, showError } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  selected?: boolean;
  /** Orange, the color of reporting wherever it is offered. */
  report?: boolean;
  disabled?: boolean;
  onPress: () => unknown;
};

export const RoundButton = ({
  icon,
  label,
  selected = false,
  report = false,
  disabled = false,
  onPress,
}: Props) => {
  // A tablet on the windshield is an arm's reach away.
  const size = useLayout().tablet ? 68 : 52;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        report && { backgroundColor: colors.orange },
        selected && { backgroundColor: colors.forest },
        pressed && { opacity: 0.7 },
        disabled && { opacity: 0.5 },
      ]}
      onPress={async () => {
        try {
          await onPress();
        } catch (error) {
          showError(error);
        }
      }}
    >
      <Ionicons
        name={icon}
        size={size * 0.46}
        color={selected || report ? colors.card : colors.forest}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  round: {
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
