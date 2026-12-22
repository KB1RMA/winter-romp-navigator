import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/components/ui';
import { LiveProvider } from '@/hooks/LiveProvider';
import { useAccountSync } from '@/hooks/useAccount';
import { useStartup } from '@/hooks/useStartup';

/** Keeps the tabs underneath a screen opened from a link. */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const loaded = useStartup();
  useAccountSync();
  if (!loaded) return null;

  return (
    <LiveProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerTintColor: colors.forest }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="history"
          options={{ headerShown: false, presentation: 'fullScreenModal' }}
        />
        <Stack.Screen
          name="drive"
          // Not a modal: iOS leaves its safe area as it was when the screen turns.
          // No swipe back either, since a stray glove would close the view.
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="join/[code]"
          options={{ title: 'Join a group', presentation: 'modal' }}
        />
        <Stack.Screen
          name="account"
          options={{ headerShown: false, presentation: 'modal' }}
        />
        <Stack.Screen
          name="scan"
          options={{ title: 'Scan QR code', presentation: 'fullScreenModal' }}
        />
      </Stack>
    </LiveProvider>
  );
}
