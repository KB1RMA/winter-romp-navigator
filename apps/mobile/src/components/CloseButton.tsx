import { Stack, useRouter } from 'expo-router';
import { Platform } from 'react-native';

/** Closes a modal. Android already shows a back arrow there. */
export const CloseButton = () => {
  const router = useRouter();
  if (Platform.OS !== 'ios') return null;

  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button
        icon="xmark"
        accessibilityLabel="Close"
        onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </Stack.Toolbar>
  );
};
