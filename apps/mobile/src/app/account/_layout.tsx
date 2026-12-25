import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { Platform, Pressable } from 'react-native';
import { colors } from '@/components/ui';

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
  return (
    <Stack screenOptions={{ headerTintColor: colors.forest }}>
      <Stack.Screen
        name="index"
        options={{
          title: 'Account',
          // Android already shows a back arrow here, which does the same.
          headerRight: ({ canGoBack }) =>
            Platform.OS === 'android' && canGoBack ? null : <CloseButton />,
        }}
      />
      <Stack.Screen
        name="sign-in"
        options={{ title: 'Sign in', headerRight: CloseButton }}
      />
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
