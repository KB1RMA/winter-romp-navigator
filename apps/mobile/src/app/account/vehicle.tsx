import { router, Stack, useNavigation } from 'expo-router';
import { useState } from 'react';
import { accountActions } from '@/actions/accountActions';
import {
  ActionRow,
  Form,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { CloseToWhereTheyWereButton } from '@/components/HeaderButtons';
import { VehicleFields } from '@/components/VehicleFields';
import { useAccount } from '@/hooks/useAccount';
import { vehicleFrom } from '@/model/profile';
import { draftFromRegistration, type VehicleDraft } from '@/model/vehicle';

const VehicleForm = ({
  initial,
  registered,
}: {
  initial: VehicleDraft;
  /** The registration it was filled in from, if any. */
  registered: string | undefined;
}) => {
  const [draft, setDraft] = useState(initial);
  const vehicle = vehicleFrom(draft);

  return (
    <>
      <VehicleFields
        draft={draft}
        registered={registered}
        onChange={(changes) => {
          setDraft((latest) => ({ ...latest, ...changes }));
        }}
      />
      <Section footer="Your group sees this, and so does a group you ask to join. Administrators can look it up.">
        <PrimaryButton
          label="Save"
          disabled={!vehicle}
          onPress={async () => {
            if (!vehicle) return;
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
