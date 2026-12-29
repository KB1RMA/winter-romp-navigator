import { groupActions } from '@/actions/groupActions';
import { startSharing } from '@/actions/locationActions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ApprovalSection } from '@/components/ApprovalSection';
import { CloseButton } from '@/components/CloseButton';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { ProfileSection } from '@/components/ProfileSection';
import { SharingChoice } from '@/components/SharingSwitch';
import { SignInSection } from '@/components/SignInSection';
import { agreeToTerms } from '@/components/terms';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';

const Confirm = ({ code, onDone }: { code: string; onDone: () => void }) => {
  const { profile } = useAppState();
  const [share, setShare] = useState(false);

  return (
    <>
      <Section title="Group">
        <InfoRow title="Group code" value={code} />
      </Section>
      <ProfileSection />
      <SharingChoice value={share} onChange={setShare} />
      <Section>
        <PrimaryButton
          label="Join group"
          busyLabel="Joining…"
          disabled={!profile.name.trim()}
          onPress={async () => {
            if (!(await agreeToTerms())) return;
            await groupActions.joinGroup(code);
            onDone();
            if (share) await startSharing();
          }}
        />
      </Section>
    </>
  );
};

/** The last step for a scanned, typed or shared code: romp://join/ABC234 */
export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { session } = useAppState();
  const { signedIn, allowed } = useAccount();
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
        ) : !allowed ? (
          <ApprovalSection />
        ) : (
          <Confirm key={groupCode} code={groupCode} onDone={showGroup} />
        )}
      </Form>
    </>
  );
}
