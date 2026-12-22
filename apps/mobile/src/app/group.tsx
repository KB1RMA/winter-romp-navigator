import { groupActions } from '@/actions/groupActions';
import type { GroupState } from '@romp/shared';
import { useState } from 'react';
import { Alert, Share, StyleSheet, Switch, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { EventGate } from '@/components/EventGate';
import { JoinForm } from '@/components/JoinForm';
import {
  Body,
  Button,
  Card,
  colors,
  Field,
  Screen,
  showError,
} from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { formatAge } from '@/model/geo';

const LeaderSettings = ({ group }: { group: GroupState }) => {
  const [name, setName] = useState(group.name);
  const [tag, setTag] = useState(group.tag);

  return (
    <Card title="Group settings">
      <Field
        label="Group name"
        autoCorrect={false}
        value={name}
        onChangeText={setName}
        maxLength={40}
      />
      <Field
        label="Tag"
        autoCorrect={false}
        value={tag}
        onChangeText={setTag}
        maxLength={40}
      />
      <Button
        label="Save"
        kind="secondary"
        disabled={!name.trim() || (name === group.name && tag === group.tag)}
        onPress={() => groupActions.updateGroup({ name, tag })}
      />
    </Card>
  );
};

const Visibility = ({
  group,
  leader,
}: {
  group: GroupState;
  leader: boolean;
}) => {
  return (
    <Card title="Visible to all attendees">
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Body muted>
            {group.published
              ? "Everyone at the event can see this group's name, tag, number of trucks and center point. Names stay private."
              : 'Only this group can see where it is.'}
            {leader ? '' : ' The group leader controls this.'}
          </Body>
        </View>
        <Switch
          accessibilityLabel="Visible to all attendees"
          value={group.published}
          disabled={!leader}
          trackColor={{ true: colors.forest }}
          onValueChange={(published) => {
            groupActions.updateGroup({ published }).catch(showError);
          }}
        />
      </View>
    </Card>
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
  const { eventCode } = useAppState();
  const me = group.members.find(({ id }) => id === memberId);
  const invite = `romp://join/${group.code}?event=${encodeURIComponent(eventCode)}`;

  return (
    <Screen>
      <Card title={group.name}>
        {group.tag ? <Body muted>{group.tag}</Body> : null}
        <View style={styles.invite}>
          <QRCode value={invite} size={150} />
          <Text
            style={styles.code}
            accessibilityLabel={`Group code ${group.code.split('').join(' ')}`}
          >
            {group.code}
          </Text>
        </View>
        <Button
          label="Invite people"
          onPress={() =>
            Share.share({
              message: `Join "${group.name}" in Romp Navigator with code ${group.code}\n${invite}`,
            })
          }
        />
      </Card>

      <Card title={`Members (${group.members.length})`}>
        {group.members.map(({ id, name, truck, leader, position }) => (
          <View key={id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Body>
                {name}
                {id === memberId ? ' (you)' : ''}
                {leader ? ' · leader' : ''}
              </Body>
              {truck ? <Body muted>{truck}</Body> : null}
            </View>
            <Body muted>
              {position ? formatAge(position.at, now) : 'Not sharing'}
            </Body>
          </View>
        ))}
      </Card>

      <Visibility group={group} leader={me?.leader ?? false} />
      {me?.leader ? <LeaderSettings group={group} /> : null}
      <Body muted>
        Organizers see how many trucks are out in each group, but not who is
        driving.
      </Body>
      <Button
        label="Leave group"
        kind="danger"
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
    </Screen>
  );
};

const GroupContent = () => {
  const { session } = useAppState();
  const { group } = useLive();

  if (!session) {
    return (
      <Screen>
        <JoinForm />
      </Screen>
    );
  }

  if (!group) {
    return (
      <Screen>
        <Card title="Connecting to your group">
          <Body muted>
            This needs a signal. The map keeps working without one.
          </Body>
          <Button
            label="Forget this group"
            kind="secondary"
            onPress={groupActions.forgetGroup}
          />
        </Card>
      </Screen>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  invite: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  code: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 6,
    color: colors.text,
  },
});
