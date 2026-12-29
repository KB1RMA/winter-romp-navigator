import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { LockedScreen } from '@/components/LockedScreen';
import { MapNeeded } from '@/components/MapNeeded';
import { PermissionSetup } from '@/components/PermissionSetup';
import { colors } from '@/components/ui';
import { LiveProvider } from '@/hooks/LiveProvider';
import { useAppState } from '@/hooks/useAppState';
import { useAccountSync, useLocked } from '@/hooks/useAccount';
import { useMapData, useMapSync } from '@/hooks/useMapData';
import { useOpenRequests } from '@/hooks/useOpenRequests';
import { useReportSync } from '@/hooks/useReports';
import { useStartup } from '@/hooks/useStartup';
import { useVehiclePrompt } from '@/hooks/useVehiclePrompt';
import { isHidden, needsMap } from '@/model/access';

/** Keeps the tabs underneath a screen opened from a link. */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const loaded = useStartup();
  const locked = useLocked();
  const { setupDone } = useAppState();
  const scheme = useColorScheme();
  // Headers and screen backgrounds, which `colors` does not reach.
  const theme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  useAccountSync();
  useReportSync();
  useMapSync();
  const hasMap = useMapData().builtAt !== null;
  useOpenRequests(loaded);
  useVehiclePrompt(loaded);
  if (!loaded) return null;

  return (
    <ThemeProvider value={theme}>
      <LiveProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{ headerTintColor: colors.accent }}
          // Covers every route, so a link cannot open a map that the tabs hide,
          // or skip past the first launch.
          screenLayout={({ route, children }) => {
            if (!setupDone) return <PermissionSetup />;
            if (isHidden(route.name, locked)) return <LockedScreen />;

            return needsMap(route.name, hasMap) ? (
              <MapNeeded />
            ) : (
              <>{children}</>
            );
          }}
        >
          <Stack.Screen
            name="(tabs)"
            // The title is what the back button says on the screens above.
            options={{ headerShown: false, title: 'Back' }}
          />
          <Stack.Screen name="trail/[id]" options={{ title: 'Trail' }} />
          <Stack.Screen
            name="poi/[id]"
            options={{ title: 'Point of interest' }}
          />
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
          <Stack.Screen name="get-map" options={{ title: 'Trail map' }} />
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
