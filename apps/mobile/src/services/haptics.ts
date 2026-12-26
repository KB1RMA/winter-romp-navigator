import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A buzz that confirms a tap, felt through gloves and without looking. */
const confirm = (android: Haptics.AndroidHaptics) => {
  const done =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(android)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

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
