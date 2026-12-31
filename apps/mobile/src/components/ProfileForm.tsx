import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  ATTENDING_LABELS,
  type Attending,
  type AttendingChoice,
  missingFrom,
  needsVehicle,
  type ProfileFields,
  ProfileForm as ProfileSchema,
  REGISTERED_AS_LABELS,
} from '@romp/shared';
import { useForm, useWatch } from 'react-hook-form';
import { accountActions } from '@/actions/accountActions';
import { useAppState } from '@/hooks/useAppState';
import { draftProfile } from '@/model/profile';
import { Paragraph, PrimaryButton, Section } from './form';
import { PickerField, refuse, TextField } from './formFields';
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
  const { control, handleSubmit, getValues, setValue } = useForm({
    resolver: zodResolver(ProfileSchema),
    defaultValues: draftProfile(account, account.name || profile.name),
  });
  const fields = useWatch({ control }) as ProfileFields;
  const { attending, vehicle } = fields;
  const missing = missingFrom(fields);

  return (
    <>
      <Section title="About you">
        <TextField
          control={control}
          name="name"
          label="Your name"
          placeholder="First and last"
          autoComplete="name"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
        />
        <PickerField
          control={control}
          name="attending"
          label="At the Romp"
          options={OPTIONS}
        />
        {attending === '' || attending === 'not-yet' ? null : (
          <TextField
            key={attending}
            control={control}
            name="registeredAs"
            label={REGISTERED_AS_LABELS[attending]}
            placeholder={
              attending === 'registered'
                ? 'Name on the registration'
                : 'Their first and last name'
            }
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
              draft={vehicle}
              onChange={(changes) => {
                // On the latest, not on what was drawn: several fields can report in between.
                setValue('vehicle', { ...getValues('vehicle'), ...changes });
              }}
            />
          ) : null}
          <Section
            title="How would they know you?"
            footer="Where you're from, past Romps, your club, or the name you go by online."
          >
            <TextField
              control={control}
              name="message"
              label="Tell the organizers about yourself"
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
              disabled={missing.length > 0}
              onPress={handleSubmit(async (request) => {
                await accountActions.askForAccess(request);
                onSent?.();
              }, refuse)}
            />
          </Section>
        </>
      )}
    </>
  );
};
