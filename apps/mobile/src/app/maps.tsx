import { router } from 'expo-router';
import { Alert } from 'react-native';
import { chooseMap, downloadRevision, removeMap } from '@/actions/mapActions';
import { ActionRow, Form, InfoRow, Section } from '@/components/form';
import { CheckForMaps } from '@/components/MapDownload';
import { showError } from '@/components/ui';
import { useAccount } from '@/hooks/useAccount';
import { useMapRevisions, useMapStatus } from '@/hooks/useMapData';
import { mapDate } from '@/model/mapRevisions';

const confirmRemoval = (id: number, name: string, isShown: boolean) => {
  Alert.alert(
    `Remove ${name}?`,
    `${isShown ? 'The latest map is shown instead. ' : ''}You need a signal to download it again.`,
    [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          try {
            removeMap(id);
          } catch (error) {
            showError(error);
          }
        },
      },
    ],
  );
};

/** Every map there is: which one is shown, and which are on this device. */
export default function MapsScreen() {
  const { maps } = useMapRevisions();
  const { syncing } = useMapStatus();
  const { allowed } = useAccount();

  return (
    <Form>
      {maps.map(({ id, name, isLatest, isSaved, isShown, isRemovable }) => (
        <Section key={id} title={`${name}${isLatest ? ' (latest)' : ''}`}>
          <InfoRow
            title={
              isShown
                ? 'Showing now'
                : isSaved
                  ? 'On this device'
                  : 'Not on this device'
            }
            detail={`Made ${mapDate(id)}`}
          />
          {isSaved && !isShown ? (
            <ActionRow
              label="Show this map"
              onPress={() => {
                chooseMap(id);
              }}
            />
          ) : null}
          {isSaved ? null : (
            <ActionRow
              label="Download"
              busyLabel="Downloading…"
              disabled={syncing}
              onPress={
                allowed
                  ? () => downloadRevision(id)
                  : () => {
                      router.push('/get-map');
                    }
              }
            />
          )}
          {isRemovable ? (
            <ActionRow
              label="Remove from this device"
              danger
              onPress={() => {
                confirmRemoval(id, name, isShown);
              }}
            />
          ) : null}
        </Section>
      ))}
      <Section footer="The latest map is always downloaded and shown, unless you show another. Trails and one-way directions change between maps, so drive by the latest. Each map takes less than 1 MB.">
        <CheckForMaps />
      </Section>
    </Form>
  );
}
