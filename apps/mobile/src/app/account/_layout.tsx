import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function AccountLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent }}>
      <Stack.Screen name="index" options={{ title: 'Account' }} />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="email" options={{ title: 'Email address' }} />
      <Stack.Screen name="ask" options={{ title: 'Ask to join' }} />
      <Stack.Screen
        name="requests/index"
        options={{ title: 'Requests to join' }}
      />
      <Stack.Screen name="requests/[userId]" options={{ title: 'Request' }} />
    </Stack>
  );
}
