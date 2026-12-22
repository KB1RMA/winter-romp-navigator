import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const subscribe = (listener: () => void) => {
  const subscription = AppState.addEventListener('change', listener);

  return () => {
    subscription.remove();
  };
};

const isForeground = () => AppState.currentState !== 'background';

export const useForeground = () =>
  useSyncExternalStore(subscribe, isForeground);
