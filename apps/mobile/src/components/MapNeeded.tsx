import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionRow, Form, Paragraph, PrimaryButton, Section } from './form';
import { colors } from './ui';

/** Stands in for a screen that is nothing without the trail map. */
export const MapNeeded = () => (
  <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
    <Form>
      <Section title="No trail map yet">
        <Paragraph>
          This needs the trail map, which is not on this device. Get it while
          you have a signal.
        </Paragraph>
      </Section>
      <Section>
        <PrimaryButton
          label="Get the trail map"
          onPress={() => {
            router.push('/get-map');
          }}
        />
        {/* The driving and 3D views have no header to go back with. */}
        <ActionRow
          label="Back"
          onPress={() => {
            router.dismissTo('/');
          }}
        />
      </Section>
    </Form>
  </SafeAreaView>
);
