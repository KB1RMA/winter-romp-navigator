import { LAND_ROVER_MODELS, type Vehicle } from '@romp/shared';
import { router, Stack, useNavigation } from 'expo-router';
import { useState } from 'react';
import { accountActions } from '@/actions/accountActions';
import {
  ActionRow,
  Form,
  Paragraph,
  PickerRow,
  PrimaryButton,
  Section,
  TextRow,
} from '@/components/form';
import { CloseToWhereTheyWereButton } from '@/components/HeaderButtons';
import { useAccount } from '@/hooks/useAccount';
import { draftFromRegistration, type VehicleDraft } from '@/model/vehicle';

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

const VehicleForm = ({
  initial,
  registered,
}: {
  initial: VehicleDraft;
  /** The registration it was filled in from, if any. */
  registered: string | undefined;
}) => {
  const typed = isTyped(initial.kind);
  const [choice, setChoice] = useState<string>(
    typed ? initial.kind : initial.model,
  );
  const [other, setOther] = useState(typed ? initial.model : '');
  const [year, setYear] = useState(initial.year);
  const [color, setColor] = useState(initial.color);
  const vehicle: Vehicle = {
    kind: isTyped(choice) ? choice : 'land-rover',
    year: Number(year),
    model: (isTyped(choice) ? other : choice).trim(),
    color: color.trim(),
  };
  const complete =
    /^(19|20)\d\d$/.test(year) && vehicle.model !== '' && vehicle.color !== '';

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
          onChange={setChoice}
        />
        {isTyped(choice) ? (
          <TextRow
            // The field keeps its own text, so each choice gets its own.
            key={choice}
            label={TYPED[choice].field}
            placeholder={TYPED[choice].placeholder}
            autoCorrect={false}
            defaultValue={other}
            onChangeText={setOther}
            maxLength={40}
          />
        ) : null}
        <TextRow
          label="Year"
          placeholder="1995"
          keyboardType="number-pad"
          defaultValue={year}
          onChangeText={setYear}
          maxLength={4}
        />
        <TextRow
          label="Color"
          placeholder="Green"
          autoCorrect={false}
          defaultValue={color}
          onChangeText={setColor}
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
      <Section footer="Your group sees this, and so does a group you ask to join. Administrators can look it up.">
        <PrimaryButton
          label="Save"
          disabled={!complete}
          onPress={async () => {
            await accountActions.saveVehicle(vehicle);
            router.back();
          }}
        />
      </Section>
    </>
  );
};

export default function VehicleScreen() {
  const { account, signedIn } = useAccount();
  // Opened from outside Account, there is no back button.
  const alone = useNavigation().getState()?.index === 0;

  if (!account || !signedIn || account.vehicle === undefined)
    return (
      <Form>
        <Section>
          <Paragraph muted>
            Sign in, with a signal, to set up your vehicle.
          </Paragraph>
        </Section>
      </Form>
    );

  const { vehicle, registrations } = account;
  const registered = vehicle
    ? undefined
    : registrations.find((entry) => entry.vehicle)?.vehicle;

  return (
    <>
      <Stack.Screen
        options={{ title: vehicle ? 'Your vehicle' : 'Add your vehicle' }}
      />
      {alone ? <CloseToWhereTheyWereButton /> : null}
      <Form>
        <VehicleForm
          initial={
            vehicle
              ? { ...vehicle, year: String(vehicle.year) }
              : draftFromRegistration(registered ?? '')
          }
          registered={registered}
        />
        {vehicle ? null : (
          <Section footer="Riding with someone else? You can add one later, under Account.">
            <ActionRow
              label="Not now"
              onPress={() => {
                router.back();
              }}
            />
          </Section>
        )}
      </Form>
    </>
  );
}
