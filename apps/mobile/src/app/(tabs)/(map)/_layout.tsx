import { isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { colors } from '@/components/ui';

/** Before Liquid Glass, buttons in a clear header are hard to make out over a photo. */
const needsBlur = Platform.OS === 'ios' && !isGlassEffectAPIAvailable();

export default function MapLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent }}>
      <Stack.Screen
        name="index"
        options={{
          title: '',
          // The map goes on underneath, up to the top of the screen.
          headerTransparent: true,
          headerShadowVisible: false,
          ...(needsBlur ? { headerBlurEffect: 'systemMaterial' } : {}),
        }}
      />
    </Stack>
  );
}
