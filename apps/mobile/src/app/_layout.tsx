import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Fragment } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { LockedScreen } from '@/components/LockedScreen';
import { colors } from '@/components/ui';
import { LiveProvider } from '@/hooks/LiveProvider';
import { useAccountSync, useLocked } from '@/hooks/useAccount';
import { useReportSync } from '@/hooks/useReports';
import { useStartup } from '@/hooks/useStartup';
import { isHidden } from '@/model/access';

/** Keeps the tabs underneath a screen opened from a link. */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const loaded = useStartup();
  const locked = useLocked();
  const scheme = useColorScheme();
  // Headers and screen backgrounds, which `colors` does not reach.
  const theme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  // Android keeps drawing a view in the colors it was made with, so make the screens again.
  // The key leaves the navigators alone, and with them where someone is.
  const redraw = Platform.OS === 'android' ? scheme : '';
  useAccountSync();
  useReportSync();
  if (!loaded) return null;

  return (
    <ThemeProvider value={theme}>
      <LiveProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{ headerTintColor: colors.accent }}
          // Covers every route, so a link cannot open a map that the tabs hide.
          screenLayout={({ route, children }) =>
            isHidden(route.name, locked) ? (
              <LockedScreen />
            ) : (
              <Fragment key={redraw}>{children}</Fragment>
            )
          }
        >
          <Stack.Screen
            name="(tabs)"
            // The title is what the back button says on the screens above.
            options={{ headerShown: false, title: 'Back' }}
          />
          <Stack.Screen name="trail/[id]" options={{ title: 'Trail' }} />
          <Stack.Screen
            name="drive"
            // Not a modal: iOS leaves its safe area as it was when the screen turns.
            // No swipe back either, since a stray glove would close the view.
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name="relief"
            // Plain and without a swipe back, for the same reasons as `drive`.
            options={{ headerShown: false, gestureEnabled: false }}
          />
          <Stack.Screen
            name="map-settings"
            options={{ title: 'Map settings', headerBackTitle: 'Back' }}
          />
          <Stack.Screen
            name="join/[code]"
            options={{ title: 'Join a group', presentation: 'modal' }}
          />
          <Stack.Screen name="report/new" options={{ title: 'New report' }} />
          <Stack.Screen name="report/[id]" options={{ title: 'Your report' }} />
          <Stack.Screen name="obstacle/[id]" options={{ title: 'Reports' }} />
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
    </ThemeProvider>
  );
}
