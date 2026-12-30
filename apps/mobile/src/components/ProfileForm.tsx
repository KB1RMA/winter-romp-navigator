import {
  type Account,
  ATTENDING_LABELS,
  type Attending,
  REGISTERED_AS_LABELS,
} from '@romp/shared';
import { useState } from 'react';
import { accountActions } from '@/actions/accountActions';
import { useAppState } from '@/hooks/useAppState';
import {
  type AttendingChoice,
  draftProfile,
  missingFrom,
  needsVehicle,
  requestFrom,
  vehicleFrom,
} from '@/model/profile';
import { draftFromRegistration } from '@/model/vehicle';
import { Paragraph, PickerRow, PrimaryButton, Section, TextRow } from './form';
import { VehicleFields } from './VehicleFields';

const OPTIONS: { value: AttendingChoice; label: string }[] = [
  { value: '', label: 'Choose' },
  ...(Object.entries(ATTENDING_LABELS) as [Attending, string][]).map(
    ([value, label]) => ({ value, label }),
  ),
  { value: 'not-yet', label: "I haven't registered" },
];

/**
 * Who someone is, for the organizers to check against the registrations. Nothing is sent, and
 * no administrator is told, until all of it is filled in.
 */
export const ProfileForm = ({
  account,
  onSent,
}: {
  account: Account;
  onSent?: () => void;
}) => {
  const { profile } = useAppState();
  const [draft, setDraft] = useState(() =>
    draftProfile(account, account.name || profile.name),
  );
  const [vehicleDraft, setVehicleDraft] = useState(() =>
    account.vehicle
      ? { ...account.vehicle, year: String(account.vehicle.year) }
      : draftFromRegistration(''),
  );
  const vehicle = vehicleFrom(vehicleDraft);
  const { attending } = draft;
  const missing = missingFrom(draft, vehicle);
  const request = requestFrom(draft, vehicle);

  const change = (changes: Partial<typeof draft>) => {
    // On the latest, not on what was drawn: several fields can report in between.
    setDraft((latest) => ({ ...latest, ...changes }));
  };

  return (
    <>
      <Section title="About you">
        <TextRow
          label="Your name"
          placeholder="First and last"
          defaultValue={draft.name}
          onChangeText={(name) => {
            change({ name });
          }}
          autoComplete="name"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
        />
        <PickerRow
          label="At the Romp"
          value={attending}
          options={OPTIONS}
          onChange={(next) => {
            change({ attending: next });
          }}
        />
        {attending === '' || attending === 'not-yet' ? null : (
          <TextRow
            key={attending}
            label={REGISTERED_AS_LABELS[attending]}
            placeholder={
              attending === 'registered'
                ? 'Name on the registration'
                : 'Their first and last name'
            }
            defaultValue={draft.registeredAs}
            onChangeText={(registeredAs) => {
              change({ registeredAs });
            }}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={80}
          />
        )}
      </Section>
      {attending === 'not-yet' ? (
        <Section title="Register first">
          <Paragraph>
            This app is only for people coming to the Winter Romp. Register for
            the event, then come back here to ask for access.
          </Paragraph>
        </Section>
      ) : (
        <>
          {needsVehicle(attending) ? (
            <VehicleFields
              draft={vehicleDraft}
              onChange={(changes) => {
                setVehicleDraft((latest) => ({ ...latest, ...changes }));
              }}
            />
          ) : null}
          <Section
            title="How would they know you?"
            footer="Where you're from, past Romps, your club, or the name you go by online."
          >
            <TextRow
              label="Tell the organizers about yourself"
              defaultValue={draft.message}
              onChangeText={(message) => {
                change({ message });
              }}
              maxLength={300}
              multiline
            />
          </Section>
          <Section
            footer={
              missing.length > 0
                ? `Still needed: ${missing.join(', ')}.`
                : 'The organizers see this and your email address. Once you are in, your group sees your vehicle.'
            }
          >
            <PrimaryButton
              label={account.request ? 'Send the changes' : 'Send for approval'}
              busyLabel="Sending…"
              disabled={!request}
              onPress={async () => {
                if (!request) return;
                await accountActions.askForAccess(request);
                onSent?.();
              }}
            />
          </Section>
        </>
      )}
    </>
  );
};
