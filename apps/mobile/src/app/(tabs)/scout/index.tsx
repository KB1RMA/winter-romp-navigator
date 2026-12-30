import { useMapData } from '@/hooks/useMapData';
import { shareTracks, shareTrailMap } from '@/actions/gpxActions';
import { startRecording, stopRecording } from '@/actions/locationActions';
import { router } from 'expo-router';
import {
  ActionRow,
  Form,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { TabHeader } from '@/components/TabHeader';
import { useAppState } from '@/hooks/useAppState';
import { useTracks } from '@/hooks/useTracks';
import { formatMiles, lengthMiles } from '@/model/geo';
import type { SavedTrack } from '@/model/scoutTrack';

const summary = ({ points, oneWay, difficulty }: SavedTrack) =>
  [
    formatMiles(lengthMiles(points.map(({ lon, lat }) => [lon, lat]))),
    `${points.length} points`,
    oneWay && 'one-way',
    difficulty,
  ]
    .filter(Boolean)
    .join(' · ');

const edit = (id: string) => {
  router.push({ pathname: '/scout/[id]', params: { id } });
};

export default function ScoutScreen() {
  const { recordingId } = useAppState();
  const tracks = useTracks();
  const hasMap = useMapData().builtAt !== null;
  const recording = tracks.find(({ id }) => id === recordingId);
  const finished = tracks.filter(({ id }) => id !== recordingId);

  return (
    <>
      <TabHeader />
      <Form>
        {recordingId ? (
          <>
            <Section title="Recording">
              <Paragraph muted>
                {recording ? summary(recording) : 'Waiting for GPS'}
              </Paragraph>
            </Section>
            <Section>
              <PrimaryButton
                label="Stop recording"
                onPress={async () => {
                  await stopRecording();
                  edit(recordingId);
                }}
              />
            </Section>
          </>
        ) : (
          <Section footer="Drive a trail to map it, then mark its direction and add notes. Works without a signal, and while you use other apps.">
            <PrimaryButton label="Start recording" onPress={startRecording} />
          </Section>
        )}
        {finished.length > 0 ? (
          <Section title="My tracks">
            {finished.map((track) => (
              <ActionRow
                key={track.id}
                label={track.name}
                detail={summary(track)}
                opens
                onPress={() => {
                  edit(track.id);
                }}
              />
            ))}
            <ActionRow
              label="Export all"
              onPress={() => shareTracks(finished)}
            />
          </Section>
        ) : null}
        {hasMap ? (
          <Section
            title="Use the trails in onX or Gaia"
            footer="Saves the trail map as a GPX file you can open in other apps."
          >
            <ActionRow label="Export trail map" onPress={shareTrailMap} />
          </Section>
        ) : null}
      </Form>
    </>
  );
}
