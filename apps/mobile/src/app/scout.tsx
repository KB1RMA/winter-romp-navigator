import { shareTracks, shareTrailMap } from '@/actions/gpxActions';
import { startRecording, stopRecording } from '@/actions/locationActions';
import { deleteTrack, saveTrack } from '@/actions/trackActions';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import {
  Body,
  Button,
  Card,
  colors,
  Field,
  Screen,
  showError,
} from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useTracks } from '@/hooks/useTracks';
import { formatMiles, lengthMiles } from '@/model/geo';
import type { SavedTrack, ScoutTrack } from '@/model/scoutTrack';

const DIFFICULTIES = ['easy', 'moderate', 'hard'] as const;

const summary = ({ points, oneWay, difficulty }: SavedTrack) =>
  [
    formatMiles(lengthMiles(points.map(({ lon, lat }) => [lon, lat]))),
    `${points.length} points`,
    oneWay && 'one-way',
    difficulty,
  ]
    .filter(Boolean)
    .join(' · ');

const Editor = ({
  track,
  onClose,
}: {
  track: SavedTrack;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState<ScoutTrack>(track);

  const change = (changes: Partial<ScoutTrack>) => {
    setDraft((current) => ({ ...current, ...changes }));
  };

  return (
    <>
      <Field
        label="Trail name"
        autoCorrect={false}
        value={draft.name}
        onChangeText={(name) => {
          change({ name });
        }}
        maxLength={60}
      />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Body>One-way</Body>
          <Body muted>In the direction you drove it</Body>
        </View>
        <Switch
          accessibilityLabel="One-way"
          value={draft.oneWay}
          onValueChange={(oneWay) => {
            change({ oneWay });
          }}
          trackColor={{ true: colors.forest }}
        />
      </View>
      <View style={styles.row}>
        {DIFFICULTIES.map((difficulty) => {
          const selected = draft.difficulty === difficulty;

          return (
            <Pressable
              key={difficulty}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                change({ difficulty: selected ? null : difficulty });
              }}
              style={[
                styles.choice,
                selected && { backgroundColor: colors.forest },
              ]}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '600',
                  color: selected ? '#FFFFFF' : colors.text,
                }}
              >
                {difficulty}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="Notes"
        placeholder="Obstacles, bypasses, where it gets wet"
        value={draft.notes}
        onChangeText={(notes) => {
          change({ notes });
        }}
        multiline
      />
      <Button
        label="Save"
        disabled={!draft.name.trim()}
        onPress={async () => {
          await saveTrack(draft);
          onClose();
        }}
      />
      <Button
        label="Delete track"
        kind="danger"
        onPress={() => {
          Alert.alert('Delete this track?', "This can't be undone.", [
            { text: 'Keep', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () => {
                deleteTrack(track.id).catch(showError);
              },
            },
          ]);
        }}
      />
    </>
  );
};

export default function ScoutScreen() {
  const { recordingId } = useAppState();
  const tracks = useTracks();
  const [editing, setEditing] = useState<string | null>(null);
  const recording = tracks.find(({ id }) => id === recordingId);
  const finished = tracks.filter(({ id }) => id !== recordingId);

  return (
    <Screen>
      <Card title={recordingId ? 'Recording' : 'Record a trail'}>
        <Body muted>
          {recordingId
            ? recording
              ? summary(recording)
              : 'Waiting for GPS'
            : 'Drive a trail to map it, then mark its direction and add notes. Works without a signal, and while you use other apps.'}
        </Body>
        {recordingId ? (
          <Button
            label="Stop recording"
            onPress={async () => {
              await stopRecording();
              setEditing(recordingId);
            }}
          />
        ) : (
          <Button label="Start recording" onPress={startRecording} />
        )}
      </Card>

      {finished.map((track) => (
        <Card key={track.id} title={track.name}>
          <Body muted>{summary(track)}</Body>
          {editing === track.id ? (
            <Editor
              track={track}
              onClose={() => {
                setEditing(null);
              }}
            />
          ) : (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Edit"
                  kind="secondary"
                  onPress={() => {
                    setEditing(track.id);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Export"
                  kind="secondary"
                  disabled={track.points.length < 2}
                  onPress={() => shareTracks([track])}
                />
              </View>
            </View>
          )}
        </Card>
      ))}

      {finished.length > 1 ? (
        <Button
          label="Export all my tracks"
          kind="secondary"
          onPress={() => shareTracks(finished)}
        />
      ) : null}

      <Card title="Use the trails in onX or Gaia">
        <Body muted>
          Saves the trail map as a GPX file you can open in other apps.
        </Body>
        <Button
          label="Export trail map"
          kind="secondary"
          onPress={shareTrailMap}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  choice: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
