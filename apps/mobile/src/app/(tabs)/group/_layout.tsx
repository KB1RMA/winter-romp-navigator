import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function GroupLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen name="index" options={{ title: 'Group' }} />
    </Stack>
  );
}
