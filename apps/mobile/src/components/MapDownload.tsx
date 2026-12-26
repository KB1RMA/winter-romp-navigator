import { syncMap } from '@/actions/mapActions';
import { useMapData, useMapStatus } from '@/hooks/useMapData';
import { ActionRow, InfoRow, Paragraph, Section } from './form';

/** Says which map this phone has, and gets a newer one. */
export const MapDownload = () => {
  const { builtAt, license } = useMapData();
  const { syncing, problem } = useMapStatus();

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
        onPress={syncMap}
      />
    </Section>
  );
};
