import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function GroupLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen name="index" options={{ title: 'Group' }} />
      <Stack.Screen name="nearby" options={{ title: 'Groups nearby' }} />
      <Stack.Screen name="ask" options={{ title: 'Ask to join' }} />
      <Stack.Screen name="start" options={{ title: 'Start a group' }} />
      <Stack.Screen name="others" options={{ title: 'Groups on the map' }} />
    </Stack>
  );
}
