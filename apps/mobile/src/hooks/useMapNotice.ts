import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { chooseMap, mapAnnounced } from '@/actions/mapActions';
import { mapDate } from '@/model/mapRevisions';
import { maySuggestVehicle } from '@/model/vehicle';
import { useAppState } from './useAppState';
import { useMapRevisions } from './useMapData';

/** Says once that a new map has arrived, but never to someone who may be driving. */
export const useMapNotice = (ready: boolean) => {
  const { announced, shown } = useMapRevisions();
  const { sharingUntil, recordingId } = useAppState();
  const resting = maySuggestVehicle(usePathname(), {
    sharing: sharingUntil !== null,
    recording: recordingId !== null,
  });
  const due = ready && resting ? announced : null;
  const id = due?.id ?? null;
  const arrived = due ? `${due.name}, ${mapDate(due.id)}` : '';
  const current = shown ? `${shown.name}, ${mapDate(shown.id)}` : '';
  const isShown = due?.isShown ?? false;

  useEffect(() => {
    if (id === null) return;

    // Marked first, so that it cannot show twice.
    try {
      mapAnnounced(id);
    } catch (error) {
      console.warn('Could not remember that a new map was announced', error);
    }

    if (isShown)
      Alert.alert(
        'There is a new trail map',
        `You are looking at it now: ${arrived}. Trails and one-way directions may have changed.`,
      );
    else
      Alert.alert(
        'There is a new trail map',
        `It is on this device: ${arrived}. You are still looking at ${current}. Trails and one-way directions may have changed.`,
        [
          { text: 'Not now', style: 'cancel' },
          {
            text: 'Show new map',
            onPress: () => {
              try {
                chooseMap(id);
              } catch (error) {
                console.warn(error);
              }
            },
          },
        ],
      );
  }, [id, isShown, arrived, current]);
};
