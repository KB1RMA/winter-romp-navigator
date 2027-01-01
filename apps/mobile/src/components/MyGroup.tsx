import { RNHostView } from '@expo/ui';
import { groupActions } from '@/actions/groupActions';
import { zodResolver } from '@hookform/resolvers/zod';
import { GroupForm, type GroupState } from '@romp/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useNow } from '@/hooks/useNow';
import { formatTime } from '@/model/geo';
import {
  CHANNEL_NOTE,
  describeRadio,
  draftRadio,
  EMERGENCY_RADIO,
} from '@/model/radio';
import { describePosition } from '@/model/sharing';
import { RadioField } from './RadioFields';
import { SharingSwitch } from './SharingSwitch';
import { VisibilitySwitch } from './VisibilitySwitch';
import {
  ActionRow,
  Form,
  InfoRow,
  PrimaryButton,
  Section,
  SwitchRow,
} from './form';
import { refuse, TextField } from './formFields';
import { colors, showError } from './ui';

const LeaderSettings = ({ group }: { group: GroupState }) => {
  const { control, handleSubmit, getValues, reset, formState } = useForm({
    resolver: zodResolver(GroupForm),
    defaultValues: {
      name: group.name,
      tag: group.tag,
      radio: draftRadio(group.radio),
    },
  });
  const name = useWatch({ control, name: 'name' });

  return (
    <Section title="Group settings" footer={CHANNEL_NOTE}>
      <TextField
        control={control}
        name="name"
        label="Group name"
        autoCorrect={false}
        maxLength={40}
      />
      <TextField
        control={control}
        name="tag"
        label="Tag"
        placeholder="Optional"
        autoCorrect={false}
        maxLength={40}
      />
      <RadioField control={control} />
      <ActionRow
        label="Save"
        disabled={!name.trim() || !formState.isDirty}
        onPress={handleSubmit(async (changes) => {
          await groupActions.updateGroup(changes);
          // What is typed now counts as saved.
          reset(getValues());
        }, refuse)}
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
        ? "Everyone at the event can see this group's name, tag, number of trucks and center point, and whether that point is approximate. Names stay private."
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
  const link = `romp://join/${group.code}`;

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
            value={position ? describePosition(position, now) : 'Not sharing'}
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
