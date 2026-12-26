import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A buzz that confirms a tap, felt through gloves and without looking. */
const confirm = (android: Haptics.AndroidHaptics) => {
  const buzz = () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  // An Android older than the effect refuses it, and gets the plain buzz.
  const done =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(android).catch(buzz)
      : buzz();

  done.catch(() => {
    // Not every device can, and nothing depends on it.
  });
};

export const feelSaved = () => {
  confirm(Haptics.AndroidHaptics.Confirm);
};

export const feelSharingOn = () => {
  confirm(Haptics.AndroidHaptics.Toggle_On);
};
