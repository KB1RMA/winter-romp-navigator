import { router, usePathname } from 'expo-router';
import { syncMap } from '@/actions/mapActions';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';
import { useMapData, useMapStatus } from '@/hooks/useMapData';
import { ActionRow, InfoRow, Paragraph, Section } from './form';

/** Says which map this phone has, and gets a newer one. */
export const MapDownload = () => {
  const { builtAt, license } = useMapData();
  const { syncing, problem } = useMapStatus();
  const { eventCode } = useAppState();
  const { signedIn } = useAccount();
  // That screen asks for both before showing this again, where there is nothing to open.
  const onGetMap = usePathname() === '/get-map';
  const needsAccess = !onGetMap && !(eventCode && signedIn);

  return (
    <Section
      title="Trail map"
      footer="The map stays on this phone and works without a signal. A newer one is looked for each time the app is opened."
    >
      {builtAt === null ? (
        <Paragraph>The trail map is not on this phone yet.</Paragraph>
      ) : (
        <InfoRow
          title="On this phone"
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
