import { Stack } from 'expo-router';
import { colors } from '@/components/ui';

export default function NewsLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent }}>
      <Stack.Screen name="index" options={{ title: 'News' }} />
    </Stack>
  );
}
