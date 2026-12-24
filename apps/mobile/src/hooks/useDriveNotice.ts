import { useEffect } from 'react';
import { Alert } from 'react-native';
import { aboutActions } from '@/actions/aboutActions';

/** Once, the first time the driving view opens. */
export const useDriveNotice = (seen: boolean) => {
  useEffect(() => {
    if (seen) return;
    Alert.alert(
      'Watch the trail, not the screen',
      'Mount this device and leave it alone while moving, or let a passenger use it. The map can be wrong: signs, organizers and your own eyes come first.',
      [
        {
          text: 'OK',
          onPress: () => {
            aboutActions.driveNoticeRead().catch(console.warn);
          },
        },
      ],
    );
  }, [seen]);
};
