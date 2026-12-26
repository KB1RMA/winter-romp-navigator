import { RNHostView } from '@expo/ui';
import { groupActions } from '@/actions/groupActions';
import type { GroupState } from '@romp/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { formatAge, formatTime } from '@/model/geo';
import {
  CHANNEL_NOTE,
  describeRadio,
  draftRadio,
  EMERGENCY_RADIO,
  readRadio,
} from '@/model/radio';
import { RadioFields } from './RadioFields';
import { SharingSwitch } from './SharingSwitch';
import { VisibilitySwitch } from './VisibilitySwitch';
import {
  ActionRow,
  Form,
  InfoRow,
  PrimaryButton,
  Section,
  SwitchRow,
  TextRow,
} from './form';
import { colors, showError } from './ui';

const LeaderSettings = ({ group }: { group: GroupState }) => {
  const [name, setName] = useState(group.name);
  const [tag, setTag] = useState(group.tag);
  const saved = draftRadio(group.radio);
  const [radio, setRadio] = useState(saved);
  const changed =
    name !== group.name ||
    tag !== group.tag ||
    JSON.stringify(radio) !== JSON.stringify(saved);

  return (
    <Section title="Group settings" footer={CHANNEL_NOTE}>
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
      <RadioFields draft={radio} onChange={setRadio} />
      <ActionRow
        label="Save"
        disabled={!name.trim() || !changed}
        onPress={() =>
          groupActions.updateGroup({ name, tag, radio: readRadio(radio) })
        }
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
        : 'Hidden: only this group can see where it is. The Romp works best when everyone can see where the groups are.',
      leader ? '' : 'The group leader controls this.',
      'Organizers see how many trucks are out in each group, but not who is driving.',
    ]
      .filter(Boolean)
      .join(' ')}
  >
    <VisibilitySwitch
      published={group.published}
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
            {/* Scanners need a light margin, which a dark card does not give. */}
            <QRCode value={link} size={170} quietZone={12} />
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
              message: `Join "${group.name}" in the No Whining app with code ${group.code}\n${link}`,
            })
          }
        />
      </Section>
    </>
  );
};

/** People nearby who asked to join. Anyone can fake a position, so members decide by who they know. */
const Requests = ({ requests }: Pick<GroupState, 'requests'>) =>
  requests.map(({ id, name, truck }) => (
    <Section
      key={id}
      title="Wants to join"
      footer="Only let in people you recognize. They will see where everyone in the group is."
    >
      <InfoRow title={name} detail={truck} />
      <ActionRow label="Let them in" onPress={() => groupActions.admit(id)} />
      <ActionRow
        label="Decline"
        danger
        onPress={() => groupActions.decline(id)}
      />
    </Section>
  ));

/** Leaders can put someone out. Folded away, so nobody does it by a stray tap. */
const RemoveMembers = ({ members }: { members: GroupState['members'] }) => {
  const [open, setOpen] = useState(false);
  if (members.length === 0) return null;

  return (
    <Section
      footer={
        open ? 'They can join again if they still have the group code.' : ''
      }
    >
      {open ? (
        members.map(({ id, name }) => (
          <ActionRow
            key={id}
            label={`Remove ${name}`}
            danger
            onPress={() => {
              Alert.alert(
                `Remove ${name}?`,
                'They stop seeing your group right away.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => {
                      groupActions.removeMember(id).catch(showError);
                    },
                  },
                ],
              );
            }}
          />
        ))
      ) : (
        <ActionRow
          label="Remove a member"
          onPress={() => {
            setOpen(true);
          }}
        />
      )}
    </Section>
  );
};

const NearbySwitch = ({ nearby }: Pick<GroupState, 'nearby'>) => {
  // Finding this phone can take a few seconds, so show that the tap worked.
  const [opening, setOpening] = useState(false);

  const change = async (open: boolean) => {
    if (!open) return groupActions.closeNearby();
    setOpening(true);

    try {
      await groupActions.openNearby();
    } finally {
      setOpening(false);
    }
  };

  return (
    <Section
      footer={
        // Both take two lines on a phone: the list jumps if the height changes.
        nearby
          ? `On until ${formatTime(nearby.closesAt)}. People close by can see this group's name and tag, and ask to join.`
          : 'For 10 minutes, people close by can ask to join without the group code. You choose who gets in.'
      }
    >
      <SwitchRow
        label="Let people nearby join"
        value={nearby !== null || opening}
        disabled={opening}
        onChange={change}
      />
    </Section>
  );
};

/** The group this phone is in: how to add people first, then who is there. */
export const MyGroup = ({
  group,
  memberId,
}: {
  group: GroupState;
  memberId: string;
}) => {
  const now = useNow();
  const me = group.members.find(({ id }) => id === memberId);
  const simulated = group.members.filter((member) => member.simulated).length;

  return (
    <Form>
      <SharingSwitch />
      <Invite group={group} />
      <Section title="Radio">
        {group.radio ? (
          <InfoRow title="This group" value={describeRadio(group.radio)} />
        ) : null}
        <InfoRow title="Emergencies" value={EMERGENCY_RADIO} />
      </Section>
      <Section
        title={`Members (${group.members.length - simulated})`}
        {...(simulated
          ? {
              footer: `A simulation is running. It added ${simulated} members who aren't real.`,
            }
          : {})}
      >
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
      {me?.leader ? (
        <RemoveMembers
          members={group.members.filter(
            (member) => member.id !== memberId && !member.simulated,
          )}
        />
      ) : null}
      <Requests requests={group.requests} />
      <NearbySwitch nearby={group.nearby} />
      <Visibility group={group} leader={me?.leader ?? false} />
      {me?.leader ? <LeaderSettings group={group} /> : null}
      <Section>
        <ActionRow
          label="Groups on the map"
          opens
          onPress={() => {
            router.push('/group/others');
          }}
        />
      </Section>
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

const styles = StyleSheet.create({
  invite: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  code: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 6,
    color: colors.text,
  },
});
