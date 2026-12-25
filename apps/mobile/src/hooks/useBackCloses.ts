import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { BackHandler } from 'react-native';

/**
 * While something is open over a screen, Android's back button or gesture closes it
 * instead of leaving the screen or the app. Does nothing on iOS, which has neither.
 */
export const useBackCloses = (open: boolean, close: () => void) => {
  const focused = useIsFocused();
  const onBack = useEffectEvent(close);

  useEffect(() => {
    if (!open || !focused) return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();

      return true;
    });

    return () => {
      listener.remove();
    };
  }, [open, focused]);
};
