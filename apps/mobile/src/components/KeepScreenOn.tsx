import { useKeepAwake } from 'expo-keep-awake';

/** Stops the screen from sleeping while it is mounted. */
export const KeepScreenOn = () => {
  useKeepAwake();

  return null;
};
