import { groupActions } from '@/actions/groupActions';
import { startSharing } from '@/actions/locationActions';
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
import { SharingChoice } from '@/components/SharingSwitch';
import { SignInSection } from '@/components/SignInSection';
import { agreeToTerms } from '@/components/terms';
import { useAccount } from '@/hooks/useAccount';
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
  const [share, setShare] = useState(false);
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
      <SharingChoice value={share} onChange={setShare} />
      <Section>
        <PrimaryButton
          label="Join group"
          busyLabel="Joining…"
          disabled={!profile.name.trim() || !(known || typed.trim())}
          onPress={async () => {
            if (!(await agreeToTerms())) return;
            await groupActions.joinGroup(code, known || typed.trim());
            onDone();
            if (share) await startSharing();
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
  const { signedIn } = useAccount();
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
        ) : !signedIn ? (
          <SignInSection />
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
