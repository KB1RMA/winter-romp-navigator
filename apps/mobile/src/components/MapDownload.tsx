import { router, usePathname } from 'expo-router';
import { syncMap } from '@/actions/mapActions';
import { useAccount } from '@/hooks/useAccount';
import { useMapData, useMapStatus } from '@/hooks/useMapData';
import { ActionRow, InfoRow, Paragraph, Section } from './form';

/** Says which map this device has, and gets a newer one. */
export const MapDownload = () => {
  const { builtAt, license } = useMapData();
  const { syncing, problem } = useMapStatus();
  const { allowed } = useAccount();
  // That screen sees to it before showing this again, where there is nothing to open.
  const onGetMap = usePathname() === '/get-map';
  const needsAccess = !onGetMap && !allowed;

  return (
    <Section
      title="Trail map"
      footer="The map stays on this device and works without a signal. A newer one is looked for each time the app is opened."
    >
      {builtAt === null ? (
        <Paragraph>The trail map is not on this device yet.</Paragraph>
      ) : (
        <InfoRow
          title="On this device"
          detail={`Map of ${new Date(builtAt).toLocaleDateString([], { dateStyle: 'medium' })}`}
        />
      )}
      {problem ? <Paragraph>{problem}</Paragraph> : null}
      {license ? <Paragraph muted>{license}</Paragraph> : null}
      <ActionRow
        label={
          syncing
            ? 'Checking…'
            : builtAt === null
              ? 'Download the trail map'
              : 'Check for a newer map'
        }
        onPress={
          needsAccess
            ? () => {
                router.push('/get-map');
              }
            : syncMap
        }
      />
    </Section>
  );
};
