import { router } from 'expo-router';
import { Paragraph, PrimaryButton, Section } from './form';

/** For a list that has nothing to show until the trail map is downloaded. */
export const MapDownloadPrompt = () => (
  <Section title="No trail map yet">
    <Paragraph>The trail map is not on this device yet.</Paragraph>
    <PrimaryButton
      label="Get the trail map"
      onPress={() => {
        router.push('/get-map');
      }}
    />
  </Section>
);
