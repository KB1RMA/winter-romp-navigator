import { LAND_ROVER_MODELS } from '@romp/shared';
import type { VehicleDraft } from '@/model/vehicle';
import { Paragraph, PickerRow, Section, TextRow } from './form';

/** The two choices that are typed instead of picked. Their values are the vehicle's kind. */
const TYPED = {
  hybrid: {
    label: 'Hybrid or custom build',
    field: 'Build',
    placeholder: 'Series III on a Discovery frame',
  },
  'other-make': {
    label: 'Not a Land Rover (sponsored)',
    field: 'Make',
    placeholder: 'Toyota Tacoma',
  },
} as const;
const isTyped = (choice: string): choice is keyof typeof TYPED =>
  Object.hasOwn(TYPED, choice);
const OPTIONS = [
  { value: '', label: 'Choose' },
  ...LAND_ROVER_MODELS.map((model) => ({ value: model, label: model })),
  ...Object.entries(TYPED).map(([value, { label }]) => ({ value, label })),
];

/**
 * The registration form's vehicle questions. `onChange` gets only what changed, to add to the
 * latest draft: fast typing can report twice before this is drawn again.
 */
export const VehicleFields = ({
  draft,
  registered,
  onChange,
}: {
  draft: VehicleDraft;
  /** The registration it was filled in from, if any. */
  registered?: string | undefined;
  onChange: (changes: Partial<VehicleDraft>) => void;
}) => {
  const choice: string = isTyped(draft.kind) ? draft.kind : draft.model;

  return (
    <>
      <Section
        title="Your vehicle"
        footer={
          registered
            ? `Your registration says "${registered}". Check what we filled in.`
            : 'The same details as on the registration form.'
        }
      >
        <PickerRow
          label="Model"
          value={choice}
          options={OPTIONS}
          onChange={(next) => {
            onChange(
              isTyped(next)
                ? { kind: next, model: '' }
                : { kind: 'land-rover', model: next },
            );
          }}
        />
        {isTyped(choice) ? (
          <TextRow
            // The field keeps its own text, so each choice gets its own.
            key={choice}
            label={TYPED[choice].field}
            placeholder={TYPED[choice].placeholder}
            autoCorrect={false}
            defaultValue={draft.model}
            onChangeText={(model) => {
              onChange({ model });
            }}
            maxLength={40}
          />
        ) : null}
        <TextRow
          label="Year"
          placeholder="1995"
          keyboardType="number-pad"
          defaultValue={draft.year}
          onChangeText={(year) => {
            onChange({ year });
          }}
          maxLength={4}
        />
        <TextRow
          label="Color"
          placeholder="Green"
          autoCorrect={false}
          defaultValue={draft.color}
          onChangeText={(color) => {
            onChange({ color });
          }}
          maxLength={30}
        />
      </Section>
      {choice === 'other-make' ? (
        <Section>
          <Paragraph muted>
            Another make needs a member to sponsor it, on their registration
            form. The app doesn't check this.
          </Paragraph>
        </Section>
      ) : null}
    </>
  );
};
