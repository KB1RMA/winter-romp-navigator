import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function ScoutLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen name="index" options={{ title: 'Scout' }} />
      <Stack.Screen name="[id]" options={{ title: 'Edit track' }} />
    </Stack>
  );
}
