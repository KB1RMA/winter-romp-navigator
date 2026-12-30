import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

/** Keeps Account underneath a screen opened from a link. */
export const unstable_settings = { anchor: 'index' };

export default function AccountLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent }}>
      <Stack.Screen name="index" options={{ title: 'Account' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="email" options={{ title: 'Email address' }} />
      <Stack.Screen name="vehicle" options={{ title: 'Your vehicle' }} />
      <Stack.Screen name="ask" options={{ title: 'Ask to join' }} />
    </Stack>
  );
}
