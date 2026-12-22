import { groupActions } from '@/actions/groupActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { CloseButton } from '@/components/CloseButton';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
  TextRow,
} from '@/components/form';
import { ProfileSection } from '@/components/ProfileSection';
import { useAppState } from '@/hooks/useAppState';

const Confirm = ({
  code,
  invitedWith,
  onDone,
}: {
  code: string;
  invitedWith: string | undefined;
  onDone: () => void;
}) => {
  const { profile, eventCode } = useAppState();
  const [typed, setTyped] = useState('');
  const known = invitedWith ?? eventCode;

  return (
    <>
      <Section title="Group">
        <InfoRow title="Group code" value={code} />
      </Section>
      <ProfileSection />
      {known ? null : (
        <Section footer="Organizers give this to registered attendees. A QR code already includes it.">
          <TextRow
            label="Event code"
            placeholder="Required"
            onChangeText={setTyped}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Section>
      )}
      <Section>
        <PrimaryButton
          label="Join group"
          busyLabel="Joining…"
          disabled={!profile.name.trim() || !(known || typed.trim())}
          onPress={async () => {
            await groupActions.joinGroup(code, known || typed.trim());
            onDone();
          }}
        />
      </Section>
    </>
  );
};

/** The last step for a scanned, typed or shared code: romp://join/ABC234?event=CODE */
export default function JoinScreen() {
  const { code, event } = useLocalSearchParams<{
    code: string;
    event?: string;
  }>();
  const router = useRouter();
  const { session } = useAppState();
  const groupCode = code.toUpperCase();

  const showGroup = () => {
    router.dismissTo('/group');
  };

  return (
    <>
      <CloseButton />
      <Form>
        {session ? (
          <Section
            title={
              session.code === groupCode
                ? "You're in this group"
                : "You're already in a group"
            }
          >
            {session.code === groupCode ? null : (
              <Paragraph>{`Leave your current group before joining ${groupCode}.`}</Paragraph>
            )}
            <ActionRow label="Go to my group" onPress={showGroup} />
          </Section>
        ) : (
          <Confirm
            key={groupCode}
            code={groupCode}
            invitedWith={event}
            onDone={showGroup}
          />
        )}
      </Form>
    </>
  );
}
