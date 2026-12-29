import { PALETTE, RADIUS, TOUCH_TARGET } from '@romp/shared';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { colors } from './colors';

export { colors };

/**
 * How a `Pressable` shows it is touched: a ripple on Android, a fade elsewhere. Its
 * container needs `overflow: 'hidden'` for the ripple to follow rounded corners.
 */
export const ripple = {
  color: 'rgba(128, 128, 128, 0.35)',
  foreground: true,
};
export const pressedStyle = Platform.OS === 'android' ? null : { opacity: 0.7 };

/** For anything made up. Practice drives use the same purple. */
export const SIMULATED_COLOR: string = PALETTE.simulatedFill.light;

export const showError = (error: unknown) => {
  Alert.alert(
    "That didn't work",
    error instanceof Error ? error.message : 'Something went wrong',
  );
};

export const Screen = ({ children }: { children: ReactNode }) => (
  <ScrollView
    style={{ backgroundColor: colors.paper }}
    contentContainerStyle={styles.screen}
    contentInsetAdjustmentBehavior="automatic"
    automaticallyAdjustKeyboardInsets
    keyboardShouldPersistTaps="handled"
  >
    {children}
  </ScrollView>
);

export const Card = ({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) => (
  <View style={styles.card}>
    {title ? <Text style={styles.title}>{title}</Text> : null}
    {children}
  </View>
);

export const Body = ({
  children,
  muted,
}: {
  children: ReactNode;
  muted?: boolean;
}) => (
  <Text style={[styles.body, muted && { color: colors.muted }]}>
    {children}
  </Text>
);

/** Shows progress while its action runs and reports failures, so callers don't have to. */
export const Button = ({
  label,
  onPress,
  kind = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => unknown;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) => {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);

    try {
      await onPress();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  const foreground =
    kind === 'primary'
      ? colors.onFill
      : kind === 'danger'
        ? colors.warning
        : colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={run}
      android_ripple={ripple}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary'
          ? { backgroundColor: colors.forest }
          : styles.outlined,
        pressed && pressedStyle,
        disabled && { opacity: 0.4 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Text style={[styles.buttonLabel, { color: foreground }]}>{label}</Text>
      )}
    </Pressable>
  );
};

export const Field = ({
  label,
  ...props
}: TextInputProps & { label: string }) => (
  <View style={{ gap: 4 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={colors.placeholder}
      {...props}
      style={[
        styles.input,
        props.multiline && { minHeight: 88, textAlignVertical: 'top' },
      ]}
    />
  </View>
);

const styles = StyleSheet.create({
  screen: {
    padding: 16,
    gap: 16,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: RADIUS.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 16,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, lineHeight: 22, color: colors.text },
  label: { fontSize: 14, fontWeight: '600', color: colors.muted },
  input: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: RADIUS.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 17,
    color: colors.text,
  },
  // Large targets: people use this with gloves on.
  button: {
    minHeight: 52,
    borderRadius: RADIUS.button,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  outlined: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  buttonLabel: { textAlign: 'center', fontSize: 17, fontWeight: '700' },
});
