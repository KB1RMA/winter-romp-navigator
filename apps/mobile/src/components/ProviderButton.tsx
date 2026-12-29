import { RNHostView } from '@expo/ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PROVIDER_NAMES, RADIUS, type Provider } from '@romp/shared';
import { type ReactNode, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { showError } from './ui';

const LOGO = 22;

/** Google asks for its logo in these colors and on white. */
const GoogleLogo = () => (
  <Svg width={LOGO} height={LOGO} viewBox="0 0 48 48">
    <Path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <Path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <Path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <Path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </Svg>
);

type Look = {
  background: string;
  border: string;
  text: string;
  logo: ReactNode;
};

const apple = (background: string, text: string): Look => ({
  background,
  border: background,
  text,
  logo: <Ionicons name="logo-apple" size={LOGO} color={text} />,
});

/** Each company's own colors, as its rules for these buttons ask. */
const LOOKS: Record<Provider, Look> = {
  apple: apple('#000000', '#FFFFFF'),
  google: {
    background: '#FFFFFF',
    border: '#747775',
    text: '#1F1F1F',
    logo: <GoogleLogo />,
  },
  facebook: {
    background: '#1877F2',
    border: '#1877F2',
    text: '#FFFFFF',
    logo: <Ionicons name="logo-facebook" size={LOGO} color="#FFFFFF" />,
  },
};

/** Apple asks for its white button on a dark background. */
const APPLE_ON_DARK = apple('#FFFFFF', '#000000');

/** "Continue with Google" and so on, as a row in a `Form`. */
export const ProviderButton = ({
  provider,
  onPress,
}: {
  provider: Provider;
  onPress: () => Promise<unknown>;
}) => {
  const [busy, setBusy] = useState(false);
  const dark = useColorScheme() === 'dark';
  const { background, border, text, logo } =
    provider === 'apple' && dark ? APPLE_ON_DARK : LOOKS[provider];
  const label = `Continue with ${PROVIDER_NAMES[provider]}`;

  const run = () => {
    setBusy(true);
    onPress()
      .catch(showError)
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <RNHostView matchContents={{ vertical: true }}>
      <View style={Platform.OS === 'android' && styles.spaced}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={run}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: background, borderColor: border },
            (busy || pressed) && styles.dimmed,
          ]}
        >
          {logo}
          <Text style={[styles.label, { color: text }]}>{label}</Text>
        </Pressable>
      </View>
    </RNHostView>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.control,
    borderWidth: 1,
  },
  label: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  // Android's form, unlike SwiftUI's, leaves no room around a row of our own.
  spaced: { paddingHorizontal: 16, paddingVertical: 6 },
  dimmed: { opacity: 0.6 },
});
