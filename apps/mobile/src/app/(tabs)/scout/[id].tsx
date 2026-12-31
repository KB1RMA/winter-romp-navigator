import { zodResolver } from '@hookform/resolvers/zod';
import { type TrackDetails, TrackForm } from '@romp/shared';
import { shareTracks } from '@/actions/gpxActions';
import { deleteTrack, saveTrack } from '@/actions/trackActions';
import { router, useLocalSearchParams } from 'expo-router';
import { type Control, useController, useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import {
  ActionRow,
  Form,
  Paragraph,
  PickerRow,
  PrimaryButton,
  Section,
} from '@/components/form';
import { SwitchField, TextField } from '@/components/formFields';
import { showError } from '@/components/ui';
import { useTracks } from '@/hooks/useTracks';
import type { SavedTrack } from '@/model/scoutTrack';

const UNRATED = 'unrated';
const DIFFICULTIES = [
  { value: UNRATED, label: 'Not rated' },
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'hard', label: 'Hard' },
] as const;

const Difficulty = ({
  control,
}: {
  control: Control<TrackDetails, unknown, TrackDetails>;
}) => {
  const { field } = useController({ control, name: 'difficulty' });

  return (
    <PickerRow
      label="Difficulty"
      value={field.value ?? UNRATED}
      options={DIFFICULTIES}
      onChange={(picked) => {
        field.onChange(picked === UNRATED ? null : picked);
      }}
    />
  );
};

const Editor = ({ track }: { track: SavedTrack }) => {
  const { name, difficulty, oneWay, notes } = track;
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(TrackForm),
    defaultValues: { name, difficulty, oneWay, notes },
    mode: 'onChange',
  });

  const remove = async () => {
    await deleteTrack(track.id);
    router.back();
  };

  return (
    <Form>
      <Section>
        <TextField
          control={control}
          name="name"
          label="Trail name"
          autoCorrect={false}
          maxLength={60}
        />
        <Difficulty control={control} />
      </Section>
      <Section footer="In the direction you drove it.">
        <SwitchField control={control} name="oneWay" label="One-way" />
      </Section>
      <Section title="Notes">
        <TextField
          control={control}
          name="notes"
          label="Notes"
          placeholder="Obstacles, bypasses, where it gets wet"
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Save"
          disabled={!formState.isValid}
          onPress={handleSubmit(async (changes) => {
            await saveTrack({ ...track, ...changes });
            router.back();
          })}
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
