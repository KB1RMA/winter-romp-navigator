import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function TrailsLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen name="index" options={{ title: 'Trails' }} />
    </Stack>
  );
}
