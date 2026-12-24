import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Pressable } from 'react-native';
import { colors } from '@/components/ui';
import { SIGN_IN_ENABLED } from '@/model/features';

const AccountButton = () => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Account"
    onPress={() => {
      router.push('/account');
    }}
    style={{
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Ionicons name="person-circle-outline" size={30} color={colors.forest} />
  </Pressable>
);

export default function NewsLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen
        name="index"
        options={{
          title: 'News',
          ...(SIGN_IN_ENABLED ? { headerRight: AccountButton } : {}),
        }}
      />
      <Stack.Screen name="organizer" options={{ title: 'Organizers' }} />
    </Stack>
  );
}
