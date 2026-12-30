import { router, usePathname } from 'expo-router';
import { syncMap } from '@/actions/mapActions';
import { useAccount } from '@/hooks/useAccount';
import { useMapData, useMapRevisions, useMapStatus } from '@/hooks/useMapData';
import { mapDate } from '@/model/mapRevisions';
import { ActionRow, InfoRow, Paragraph, Section } from './form';

/** Looks for a newer map, or leads to what is needed to get one, and says what went wrong. */
export const CheckForMaps = () => {
  const { builtAt } = useMapData();
  const { syncing, problem } = useMapStatus();
  const { allowed } = useAccount();
  // That screen sees to it before showing this again, where there is nothing to open.
  const onGetMap = usePathname() === '/get-map';

  return (
    <>
      {problem ? <Paragraph>{problem}</Paragraph> : null}
      <ActionRow
        label={
          syncing
            ? 'Checking…'
            : builtAt === null
              ? 'Download the trail map'
              : 'Check for a newer map'
        }
        onPress={
          !onGetMap && !allowed
            ? () => {
                router.push('/get-map');
              }
            : syncMap
        }
      />
    </>
  );
};

/** Says which map this device shows, and leads to the others. */
export const MapDownload = () => {
  const { license } = useMapData();
  const { shown, isOld } = useMapRevisions();
  const onGetMap = usePathname() === '/get-map';

  return (
    <Section
      title="Trail map"
      footer="Maps stay on this device and work without a signal. The latest one is downloaded when the app is opened."
    >
      {shown ? (
        <InfoRow
          title={`${shown.name}${isOld ? ', not the latest' : ''}`}
          detail={`Made ${mapDate(shown.id)}`}
        />
      ) : (
        <Paragraph>The trail map is not on this device yet.</Paragraph>
      )}
      {license ? <Paragraph muted>{license}</Paragraph> : null}
      {onGetMap ? null : (
        <ActionRow
          label="Choose and manage maps"
          opens
          onPress={() => {
            router.push('/maps');
          }}
        />
      )}
      <CheckForMaps />
    </Section>
  );
};
