import { groupActions } from '@/actions/groupActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { AboutSection } from '@/components/AboutSection';
import {
  ActionRow,
  Form,
  Paragraph,
  PrimaryButton,
  Section,
  TextRow,
} from '@/components/form';
import { MyGroup } from '@/components/MyGroup';
import { TabHeader } from '@/components/TabHeader';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { parseGroupCode } from '@/model/invite';

const JoinRequest = () => {
  const { joinRequest } = useAppState();
  if (!joinRequest) return null;
  const { groupName, status } = joinRequest;

  return status === 'pending' ? (
    <Section
      title={`Waiting for ${groupName}`}
      footer="A request lasts 5 minutes."
    >
      <Paragraph>
        Ask someone in the group to open their Group tab and let you in.
      </Paragraph>
      <ActionRow
        label="Cancel request"
        danger
        onPress={groupActions.clearRequest}
      />
    </Section>
  ) : (
    <Section
      title={
        status === 'declined'
          ? `${groupName} declined`
          : `No answer from ${groupName}`
      }
    >
      <Paragraph>
        {status === 'declined'
          ? 'If that was a mistake, ask them for their QR code.'
          : 'Your request ran out. You can ask again, or scan their QR code.'}
      </Paragraph>
      <ActionRow label="OK" onPress={groupActions.clearRequest} />
    </Section>
  );
};

const WaysToJoin = () => {
  const [code, setCode] = useState('');

  return (
    <>
      <Section footer="In the group, the QR code is on the Group tab.">
        <PrimaryButton
          label="Scan QR code"
          onPress={() => {
            router.push('/scan');
          }}
        />
      </Section>
      <Section title="Or enter a group code">
        <TextRow
          label="Group code"
          placeholder="6 characters"
          autoCorrect={false}
          autoCapitalize="characters"
          onChangeText={setCode}
          maxLength={6}
        />
        <ActionRow
          label="Continue"
          disabled={code.trim().length !== 6}
          onPress={() => {
            router.push({
              pathname: '/join/[code]',
              params: { code: parseGroupCode(code) },
            });
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Find a group nearby"
          detail="When you are standing next to them"
          opens
          onPress={() => {
            router.push('/group/nearby');
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Start a new group"
          opens
          onPress={() => {
            router.push('/group/start');
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Groups on the map"
          opens
          onPress={() => {
            router.push('/group/others');
          }}
        />
      </Section>
      <AboutSection />
    </>
  );
};

const CurrentGroup = ({ memberId }: { memberId: string }) => {
  const { group } = useLive();
  if (group) return <MyGroup group={group} memberId={memberId} />;

  return (
    <Form>
      <Section title="Connecting to your group">
        <Paragraph muted>
          This needs a signal. The map keeps working without one.
        </Paragraph>
        <ActionRow
          label="Forget this group"
          danger
          onPress={groupActions.forgetGroup}
        />
      </Section>
    </Form>
  );
};

const GroupContent = () => {
  const { session, joinRequest, positionToClear } = useAppState();

  // Their place in the group is enough, so nobody loses it when a sign-in ends.
  return session ? (
    <CurrentGroup memberId={session.memberId} />
  ) : (
    <Form>
      {positionToClear ? (
        <Section>
          <Paragraph muted>
            Your last group may still see your last position. It is removed once
            this app is open and has a signal.
          </Paragraph>
        </Section>
      ) : null}
      <JoinRequest />
      {joinRequest?.status === 'pending' ? null : <WaysToJoin />}
    </Form>
  );
};

export default function GroupScreen() {
  return (
    <>
      <TabHeader />
      <GroupContent />
    </>
  );
}
