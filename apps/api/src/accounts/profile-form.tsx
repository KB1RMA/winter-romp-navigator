/** The account page's version of the app's profile form. It has no scripts, so the server checks it. */
import {
  type Account,
  type AskForAccess,
  Attending,
  ATTENDING_LABELS,
  LAND_ROVER_MODELS,
  ProfileForm,
  type VehicleKind,
} from '@romp/shared';
import type { ComponentProps } from 'react';

const FIELDS = [
  'name',
  'attending',
  'registeredAs',
  'kind',
  'model',
  'year',
  'color',
  'message',
] as const;
type Field = (typeof FIELDS)[number];

/** What was typed, all of it text, so a mistake does not lose the rest. */
export type FormFields = Record<Field, string>;

export const profileFields = (body: Record<string, unknown>) =>
  Object.fromEntries(
    FIELDS.map((field) => {
      const value = body[field];

      return [field, typeof value === 'string' ? value.trim() : ''];
    }),
  ) as FormFields;

export const savedFields = ({
  name,
  request,
  vehicle,
}: Account): FormFields => ({
  name: request?.name || name || '',
  attending: request?.attending ?? '',
  registeredAs: request?.registeredAs ?? '',
  kind: vehicle?.kind ?? 'land-rover',
  model: vehicle?.model ?? '',
  year: vehicle ? String(vehicle.year) : '',
  color: vehicle?.color ?? '',
  message: request?.message ?? '',
});

/** The request to save, or what to ask for again. The app's form checks the same way. */
export const readProfile = ({
  name,
  attending,
  registeredAs,
  message,
  ...vehicle
}: FormFields): { profile: AskForAccess } | { problem: string } => {
  const { data, error } = ProfileForm.safeParse({
    name,
    attending: Attending.safeParse(attending).data ?? '',
    registeredAs,
    message,
    vehicle,
  });

  return data
    ? { profile: data }
    : {
        problem: `Check ${error.issues.map((issue) => issue.message).join(', ')}.`,
      };
};

const VEHICLE_KINDS: Record<VehicleKind, string> = {
  'land-rover': 'Land Rover',
  hybrid: 'Hybrid or custom build',
  'other-make': 'Not a Land Rover (sponsored)',
};

type SelectProps = {
  name: Field;
  label: string;
  options: [value: string, label: string][];
  chosen: string;
};

const Select = ({ name, label, options, chosen }: SelectProps) => (
  <>
    <label htmlFor={name}>{label}</label>
    <select id={name} name={name} defaultValue={chosen} required>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  </>
);

type InputProps = ComponentProps<'input'> & {
  name: Field;
  label: string;
  value: string;
};

const Input = ({ name, label, value, ...attributes }: InputProps) => (
  <>
    <label htmlFor={name}>{label}</label>
    <input id={name} name={name} defaultValue={value} {...attributes} />
  </>
);

/**
 * The inside of the form. forms.css hides the vehicle from a passenger. A hidden field cannot be
 * `required`, or a passenger could not send this, so the server checks those.
 */
export const ProfileInputs = ({ fields }: { fields: FormFields }) => (
  <>
    <Input
      name="name"
      label="Your name"
      value={fields.name}
      autoComplete="name"
      maxLength={80}
      required
    />
    <Select
      name="attending"
      label="At the Romp"
      options={[['', 'Choose'], ...Object.entries(ATTENDING_LABELS)]}
      chosen={fields.attending}
    />
    <Input
      name="registeredAs"
      label="Name on the registration"
      value={fields.registeredAs}
      maxLength={80}
      aria-describedby="whose"
      required
    />
    <p className="hint" id="whose">
      If you ride with someone, or a member sponsors you, give their name.
    </p>
    <fieldset>
      <legend>Your vehicle</legend>
      <Select
        name="kind"
        label="Kind"
        options={Object.entries(VEHICLE_KINDS)}
        chosen={fields.kind}
      />
      <Input
        name="model"
        label="Model, or make and model"
        value={fields.model}
        list="models"
        maxLength={40}
      />
      <Input
        name="year"
        label="Year"
        value={fields.year}
        inputMode="numeric"
        pattern="(19|20)[0-9]{2}"
        maxLength={4}
      />
      <Input name="color" label="Color" value={fields.color} maxLength={30} />
      <datalist id="models">
        {LAND_ROVER_MODELS.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
    </fieldset>
    <label htmlFor="message">How would the organizers know you?</label>
    <textarea
      id="message"
      name="message"
      rows={4}
      maxLength={300}
      aria-describedby="about"
      defaultValue={fields.message}
      required
    />
    <p className="hint" id="about">
      Where you’re from, past Romps, your club, or the name you go by online.
    </p>
  </>
);
