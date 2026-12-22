import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

export const colors = {
  forest: '#1F3D2B',
  orange: '#D9480F',
  danger: '#C92A2A',
  paper: '#F5F3EC',
  card: '#FFFFFF',
  line: '#DDD9CC',
  text: '#1C1F1A',
  muted: '#62665C',
};

/** For anything made up. Practice drives use the same purple. */
export const SIMULATED_COLOR = '#5F3DC4';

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
      ? '#FFFFFF'
      : kind === 'danger'
        ? colors.orange
        : colors.forest;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={run}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary'
          ? { backgroundColor: colors.forest }
          : styles.outlined,
        { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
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
      placeholderTextColor="#9A9C92"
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
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: 16,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  body: { fontSize: 16, lineHeight: 22, color: colors.text },
  label: { fontSize: 14, fontWeight: '600', color: colors.muted },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 17,
    color: colors.text,
  },
  // Large targets: people use this with gloves on.
  button: {
    minHeight: 52,
    borderRadius: 12,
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
