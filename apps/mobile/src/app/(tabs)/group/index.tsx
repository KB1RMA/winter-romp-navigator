import { RNHostView } from '@expo/ui';
import { groupActions } from '@/actions/groupActions';
import type { GroupState } from '@romp/shared';
import { useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { EventGate } from '@/components/EventGate';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
  SwitchRow,
  TextRow,
} from '@/components/form';
import { JoinForm } from '@/components/JoinForm';
import { colors, showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { formatAge } from '@/model/geo';

const LeaderSettings = ({ group }: { group: GroupState }) => {
  const [name, setName] = useState(group.name);
  const [tag, setTag] = useState(group.tag);

  return (
    <Section title="Group settings">
      <TextRow
        label="Group name"
        autoCorrect={false}
        defaultValue={group.name}
        onChangeText={setName}
        maxLength={40}
      />
      <TextRow
        label="Tag"
        placeholder="Optional"
        autoCorrect={false}
        defaultValue={group.tag}
        onChangeText={setTag}
        maxLength={40}
      />
      <ActionRow
        label="Save"
        disabled={!name.trim() || (name === group.name && tag === group.tag)}
        onPress={() => groupActions.updateGroup({ name, tag })}
      />
    </Section>
  );
};

const Visibility = ({
  group,
  leader,
}: {
  group: GroupState;
  leader: boolean;
}) => (
  <Section
    footer={[
      group.published
        ? "Everyone at the event can see this group's name, tag, number of trucks and center point. Names stay private."
        : 'Only this group can see where it is.',
      leader ? '' : 'The group leader controls this.',
      'Organizers see how many trucks are out in each group, but not who is driving.',
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <SwitchRow
      label="Visible to all attendees"
      value={group.published}
      disabled={!leader}
      onChange={(published) => groupActions.updateGroup({ published })}
    />
  </Section>
);

const Invite = ({ group }: { group: GroupState }) => {
  const { eventCode } = useAppState();
  const link = `romp://join/${group.code}?event=${encodeURIComponent(eventCode)}`;

  return (
    <>
      <Section title={group.tag ? `${group.name} · ${group.tag}` : group.name}>
        <RNHostView matchContents={{ vertical: true }}>
          <View style={styles.invite}>
            <QRCode value={link} size={170} />
            <Text
              style={styles.code}
              accessibilityLabel={`Group code ${group.code.split('').join(' ')}`}
            >
              {group.code}
            </Text>
          </View>
        </RNHostView>
      </Section>
      <Section>
        <PrimaryButton
          label="Invite people"
          onPress={() =>
            Share.share({
              message: `Join "${group.name}" in Romp Navigator with code ${group.code}\n${link}`,
            })
          }
        />
      </Section>
    </>
  );
};

const MyGroup = ({
  group,
  memberId,
}: {
  group: GroupState;
  memberId: string;
}) => {
  const now = useNow();
  const me = group.members.find(({ id }) => id === memberId);

  return (
    <Form>
      <Invite group={group} />
      <Section title={`Members (${group.members.length})`}>
        {group.members.map(({ id, name, truck, leader, position }) => (
          <InfoRow
            key={id}
            title={[
              id === memberId ? `${name} (you)` : name,
              leader ? 'leader' : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            detail={truck}
            value={position ? formatAge(position.at, now) : 'Not sharing'}
          />
        ))}
      </Section>
      <Visibility group={group} leader={me?.leader ?? false} />
      {me?.leader ? <LeaderSettings group={group} /> : null}
      <Section>
        <ActionRow
          label="Leave group"
          danger
          onPress={() => {
            Alert.alert(
              'Leave this group?',
              'Your location is removed for everyone in it.',
              [
                { text: 'Stay', style: 'cancel' },
                {
                  text: 'Leave',
                  style: 'destructive',
                  onPress: () => {
                    groupActions.leaveGroup().catch(showError);
                  },
                },
              ],
            );
          }}
        />
      </Section>
    </Form>
  );
};

const GroupContent = () => {
  const { session } = useAppState();
  const { group } = useLive();

  if (!session) {
    return (
      <Form>
        <JoinForm />
      </Form>
    );
  }

  if (!group) {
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
  }

  return <MyGroup group={group} memberId={session.memberId} />;
};

export default function GroupScreen() {
  return (
    <EventGate>
      <GroupContent />
    </EventGate>
  );
}

const styles = StyleSheet.create({
  invite: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  code: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 6,
    color: colors.text,
  },
});
