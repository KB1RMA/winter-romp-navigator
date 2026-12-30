import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GetMap } from '@/components/GetMap';
import { LockedScreen } from '@/components/LockedScreen';
import { MapNeeded } from '@/components/MapNeeded';
import { PermissionSetup } from '@/components/PermissionSetup';
import { colors } from '@/components/ui';
import { LiveProvider } from '@/hooks/LiveProvider';
import { useAppState } from '@/hooks/useAppState';
import { useAccount, useAccountSync, useLocked } from '@/hooks/useAccount';
import { useHasMap } from '@/hooks/useHasMap';
import { useMapLater, useMapSync } from '@/hooks/useMapData';
import { useMapNotice } from '@/hooks/useMapNotice';
import { useOpenNotices } from '@/hooks/useOpenNotices';
import { useReportSync } from '@/hooks/useReports';
import { useStartup } from '@/hooks/useStartup';
import { useVehiclePrompt } from '@/hooks/useVehiclePrompt';
import { asksPermissions, isHidden, needsMap, offersMap } from '@/model/access';

/** Keeps the tabs underneath a screen opened from a link. */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const loaded = useStartup();
  const locked = useLocked();
  const scheme = useColorScheme();
  // Headers and screen backgrounds, which `colors` does not reach.
  const theme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  useAccountSync();
  useReportSync();
  useMapSync();
  const hasMap = useHasMap();
  const { later, putOff } = useMapLater();
  const { allowed } = useAccount();
  const { session, recordingId, setupDone } = useAppState();
  useOpenNotices(loaded);
  useVehiclePrompt(loaded && setupDone);
  useMapNotice(loaded && setupDone);
  if (!loaded) return null;

  return (
    <ThemeProvider value={theme}>
      <LiveProvider>
        <StatusBar style="auto" />
        <Stack
          screenOptions={{ headerTintColor: colors.accent }}
          // Covers every route, so a link cannot open a map that the tabs hide.
          // In the order someone new meets them: an account, the map, then permissions.
          screenLayout={({ route, children }) => {
            if (isHidden(route.name, locked)) return <LockedScreen />;

            if (
              offersMap(route.name, {
                allowed,
                hasMap,
                putOff: later,
                inGroup: session !== null,
                recording: recordingId !== null,
              })
            )
              return (
                <SafeAreaView
                  style={{ flex: 1, backgroundColor: colors.paper }}
                >
                  <GetMap onLater={putOff} />
                </SafeAreaView>
              );

            if (asksPermissions(route.name, setupDone))
              return <PermissionSetup />;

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
          <Stack.Screen name="maps" options={{ title: 'Trail maps' }} />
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
            name="organizer"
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
