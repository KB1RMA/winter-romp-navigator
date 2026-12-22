import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { EventGate } from '@/components/EventGate';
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
import { useNotifications } from '@/hooks/useNotifications';
import { useOrganizer, useOrganizerStats } from '@/hooks/useOrganizer';

const NotificationPrompt = () => {
  const { allowed, enable } = useNotifications();
  if (allowed) return null;

  return (
    <Card title="Get notified about announcements">
      <Button label="Turn on notifications" onPress={enable} />
    </Card>
  );
};

const TruckCount = ({ organizerKey }: { organizerKey: string }) => {
  const { stats, failed } = useOrganizerStats(organizerKey);

  return (
    <Card title="Trucks on the trails">
      <Text style={styles.count}>{stats ? stats.trucksOnTrails : '–'}</Text>
      <Body muted>
        {failed ? "Can't update right now. " : ''}Counts trucks that shared a
        location in the last 15 minutes, so the real number may be higher.
      </Body>
      {stats?.groups.map(({ id, name, tag, onTrails, sharing }) => (
        <View key={id} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Body>{tag ? `${name} · ${tag}` : name}</Body>
          </View>
          <Body muted>
            {onTrails} of {sharing} on trails
          </Body>
        </View>
      ))}
    </Card>
  );
};

const Announce = ({
  onSend,
}: {
  onSend: (announcement: { title: string; body: string }) => Promise<void>;
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const send = async () => {
    await onSend({ title, body });
    setTitle('');
    setBody('');
  };

  return (
    <Card title="Send an announcement">
      <Field
        label="Title"
        value={title}
        onChangeText={setTitle}
        maxLength={80}
      />
      <Field
        label="Message"
        value={body}
        onChangeText={setBody}
        maxLength={500}
        multiline
      />
      <Button
        label="Send to everyone"
        disabled={!title.trim()}
        onPress={() => {
          Alert.alert('Send to everyone?', title, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Send',
              onPress: () => {
                send().catch(showError);
              },
            },
          ]);
        }}
      />
    </Card>
  );
};

const Organizer = () => {
  const { refresh } = useLive();
  const { key, unlock, lock, announce } = useOrganizer();
  const [entered, setEntered] = useState('');

  if (!key) {
    return (
      <Card title="Organizers">
        <Field
          label="Organizer key"
          value={entered}
          onChangeText={setEntered}
          secureTextEntry
          autoCapitalize="none"
        />
        <Button
          label="Unlock"
          kind="secondary"
          disabled={!entered.trim()}
          onPress={async () => {
            await unlock(entered.trim());
            setEntered('');
          }}
        />
      </Card>
    );
  }

  return (
    <>
      <TruckCount organizerKey={key} />
      <Announce
        onSend={async (announcement) => {
          await announce(key, announcement);
          await refresh();
        }}
      />
      <Button label="Lock organizer tools" kind="secondary" onPress={lock} />
    </>
  );
};

const NewsContent = () => {
  const { announcements } = useLive();

  return (
    <Screen>
      <NotificationPrompt />
      {announcements.length === 0 ? (
        <Card title="No announcements yet">
          <Body muted>Updates from the organizers show up here.</Body>
        </Card>
      ) : (
        announcements.map(({ id, title, body, createdAt }) => (
          <Card key={id} title={title}>
            {body ? <Body>{body}</Body> : null}
            <Body muted>
              {new Date(createdAt).toLocaleString([], {
                weekday: 'short',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </Body>
          </Card>
        ))
      )}
      <Organizer />
    </Screen>
  );
};

export default function NewsScreen() {
  return (
    <EventGate>
      <NewsContent />
    </EventGate>
  );
}

const styles = StyleSheet.create({
  count: { fontSize: 64, fontWeight: '800', color: colors.forest },
  row: { flexDirection: 'row', gap: 12 },
});
