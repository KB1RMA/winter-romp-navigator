import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { askPermission, finishSetup } from '@/actions/setupActions';
import { useUnansweredPermissions } from '@/hooks/useUnansweredPermissions';
import { Form, Paragraph, PrimaryButton, Section } from './form';
import { colors } from './ui';

const STEPS = {
  location: {
    title: 'Your location',
    why: 'Shows where you are on the trail map, and lets you record tracks and share your truck with your group.',
    choose:
      'Choose "While Using the App" and leave precise location on. Sharing and recording keep going with the screen off once you turn them on, so "Always" is not needed. Sharing stays off until you turn it on.',
  },
  notifications: {
    title: 'Event announcements',
    why: 'Hear from the organizers during the event, even when the app is closed.',
    choose: 'Choose "Allow" on the next prompt to get them.',
  },
  camera: {
    title: 'Camera',
    why: "Scans a group's QR code so you can join it, and takes photos for trail reports.",
    choose: 'Nothing is photographed until you choose to.',
  },
};

/** Shown on first launch: says what each permission is for, then lets the system ask. */
export const PermissionSetup = () => {
  const kinds = useUnansweredPermissions();
  const [done, setDone] = useState(0);
  const kind = kinds?.[done];
  const nothingLeft = kinds !== null && !kind;

  useEffect(() => {
    if (nothingLeft) finishSetup().catch(console.warn);
  }, [nothingLeft]);

  const step = kind ? STEPS[kind] : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      {kind && step ? (
        <Form>
          <Section
            title={step.title}
            footer={`Step ${String(done + 1)} of ${String(kinds.length)}. You can change this later in your device's settings.`}
          >
            <Paragraph>{step.why}</Paragraph>
            <Paragraph muted>{step.choose}</Paragraph>
          </Section>
          <Section>
            {/* No way around the system's prompt: Apple rejects one. */}
            <PrimaryButton
              label="Continue"
              onPress={async () => {
                await askPermission(kind);
                setDone(done + 1);
              }}
            />
          </Section>
        </Form>
      ) : null}
    </SafeAreaView>
  );
};
