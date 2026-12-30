import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function OrganizerLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent }}>
      <Stack.Screen
        name="requests/index"
        options={{ title: 'Requests to join' }}
      />
      <Stack.Screen name="requests/[userId]" options={{ title: 'Request' }} />
      <Stack.Screen name="people/index" options={{ title: 'People' }} />
      <Stack.Screen name="people/[userId]" options={{ title: 'Person' }} />
      <Stack.Screen name="flagged" options={{ title: 'Flagged content' }} />
      <Stack.Screen name="announce" options={{ title: 'Announcement' }} />
      <Stack.Screen name="trucks" options={{ title: 'Trucks on the trails' }} />
      <Stack.Screen name="simulation" options={{ title: 'Simulation' }} />
    </Stack>
  );
}
