import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { colors, pressedStyle, ripple, showError } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';

type Props = {
  icon: IconName;
  label: string;
  selected?: boolean;
  /** Orange, the color of reporting wherever it is offered. */
  report?: boolean;
  disabled?: boolean;
  onPress: () => unknown;
};

/** iOS 26 and up draws these as Liquid Glass. Elsewhere they are solid. */
const glass = isGlassEffectAPIAvailable();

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

  const filled = report ? colors.orange : selected ? colors.forest : null;
  const circle = { width: size, height: size, borderRadius: size / 2 };
  const symbol = (
    // Not on the button: fading a parent of glass makes the glass vanish.
    <View style={disabled && styles.disabled}>
      <Icon
        name={icon}
        size={size * 0.46}
        color={filled ? colors.onFill : colors.accent}
      />
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      android_ripple={ripple}
      style={({ pressed }) => [
        circle,
        // Glass draws outside its bounds as it is pressed.
        !glass && styles.round,
        styles.centered,
        !glass && { backgroundColor: filled ?? colors.card },
        !glass && pressed && pressedStyle,
        !glass && disabled && styles.disabled,
      ]}
      onPress={async () => {
        try {
          await onPress();
        } catch (error) {
          showError(error);
        }
      }}
    >
      {glass ? (
        <GlassView
          isInteractive={!disabled}
          // Tinted, or an icon is hard to make out against the photo behind it.
          tintColor={filled ?? colors.compassFace}
          style={[circle, styles.centered]}
        >
          {symbol}
        </GlassView>
      ) : (
        symbol
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  round: { overflow: 'hidden' },
  centered: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
