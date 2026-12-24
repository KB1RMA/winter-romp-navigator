import { Picker, Row, Spacer, Text } from '@expo/ui';
import { shareTracks } from '@/actions/gpxActions';
import { deleteTrack, saveTrack } from '@/actions/trackActions';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import {
  ActionRow,
  Form,
  Paragraph,
  PrimaryButton,
  Section,
  SwitchRow,
  TextRow,
  rowPadding,
} from '@/components/form';
import { showError } from '@/components/ui';
import { useTracks } from '@/hooks/useTracks';
import type { SavedTrack, ScoutTrack } from '@/model/scoutTrack';

const UNRATED = 'unrated';
const DIFFICULTIES = [
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
] as const;

const Editor = ({ track }: { track: SavedTrack }) => {
  const [draft, setDraft] = useState<ScoutTrack>(track);

  const change = (changes: Partial<ScoutTrack>) => {
    setDraft((current) => ({ ...current, ...changes }));
  };

  const remove = async () => {
    await deleteTrack(track.id);
    router.back();
  };

  return (
    <Form>
      <Section>
        <TextRow
          label="Trail name"
          autoCorrect={false}
          defaultValue={track.name}
          onChangeText={(name) => {
            change({ name });
          }}
          maxLength={60}
        />
        <Row alignment="center" modifiers={rowPadding}>
          <Text textStyle={{ fontSize: 17 }}>Difficulty</Text>
          <Spacer flexible />
          <Picker
            accessibilityLabel="Difficulty"
            selectedValue={draft.difficulty ?? UNRATED}
            onValueChange={(picked) => {
              change({
                difficulty:
                  DIFFICULTIES.find(({ value }) => value === picked)?.value ??
                  null,
              });
            }}
          >
            <Picker.Item label="Not rated" value={UNRATED} />
            {DIFFICULTIES.map(({ value, label }) => (
              <Picker.Item key={value} label={label} value={value} />
            ))}
          </Picker>
        </Row>
      </Section>
      <Section footer="In the direction you drove it.">
        <SwitchRow
          label="One-way"
          value={draft.oneWay}
          onChange={(oneWay) => {
            change({ oneWay });
          }}
        />
      </Section>
      <Section title="Notes">
        <TextRow
          label="Notes"
          placeholder="Obstacles, bypasses, where it gets wet"
          defaultValue={track.notes}
          onChangeText={(notes) => {
            change({ notes });
          }}
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Save"
          disabled={!draft.name.trim()}
          onPress={async () => {
            await saveTrack(draft);
            router.back();
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Export this track"
          disabled={track.points.length < 2}
          onPress={() => shareTracks([track])}
        />
      </Section>
      <Section>
        <ActionRow
          label="Delete track"
          danger
          onPress={() => {
            Alert.alert('Delete this track?', "This can't be undone.", [
              { text: 'Keep', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  remove().catch(showError);
                },
              },
            ]);
          }}
        />
      </Section>
    </Form>
  );
};

export default function TrackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const track = useTracks().find((candidate) => candidate.id === id);

  return track ? (
    <Editor track={track} />
  ) : (
    <Form>
      <Section>
        <Paragraph muted>This track is no longer here.</Paragraph>
      </Section>
    </Form>
  );
}
