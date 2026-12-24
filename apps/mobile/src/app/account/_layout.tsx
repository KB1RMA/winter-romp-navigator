import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, Stack } from 'expo-router';
import { Pressable } from 'react-native';
import { colors } from '@/components/ui';
import { SIGN_IN_ENABLED } from '@/model/features';

const CloseButton = () => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Close"
    onPress={() => {
      router.dismissTo('/');
    }}
    style={{
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Ionicons name="close" size={26} color={colors.forest} />
  </Pressable>
);

export default function AccountLayout() {
  // A link must not reach a sign-in that is switched off.
  if (!SIGN_IN_ENABLED) return <Redirect href="/" />;

  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen
        name="index"
        options={{ title: 'Account', headerRight: CloseButton }}
      />
      <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
      <Stack.Screen name="ask" options={{ title: 'Ask to join' }} />
      <Stack.Screen
        name="requests/index"
        options={{ title: 'Requests to join' }}
      />
      <Stack.Screen name="requests/[userId]" options={{ title: 'Request' }} />
    </Stack>
  );
}
