import { Alert } from 'react-native';
import { groupActions } from '@/actions/groupActions';
import { showError } from './ui';

/** For a name or tag that breaks the terms. */
export const askToReportGroup = (
  { id, name }: { id: string; name: string },
  onReported: () => void = () => undefined,
) => {
  Alert.alert(
    `Report ${name}?`,
    'For an offensive name or tag. You will no longer see the group, and the organizers look at it.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: () => {
          groupActions.reportGroup(id).then(onReported).catch(showError);
        },
      },
    ],
  );
};
