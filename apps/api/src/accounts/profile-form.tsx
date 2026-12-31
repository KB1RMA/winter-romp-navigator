/** The account page's version of the app's profile form. It has no scripts, so the server checks it. */
import {
  type Account,
  AskForAccess,
  ATTENDING_LABELS,
  LAND_ROVER_MODELS,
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

/** What was typed, so a mistake does not lose the rest. */
export type ProfileFields = Record<Field, string>;

export const profileFields = (body: Record<string, unknown>) =>
  Object.fromEntries(
    FIELDS.map((field) => {
      const value = body[field];

      return [field, typeof value === 'string' ? value.trim() : ''];
    }),
  ) as ProfileFields;

export const savedFields = ({
  name,
  request,
  vehicle,
}: Account): ProfileFields => ({
  name: request?.name || name || '',
  attending: request?.attending ?? '',
  registeredAs: request?.registeredAs ?? '',
  kind: vehicle?.kind ?? 'land-rover',
  model: vehicle?.model ?? '',
  year: vehicle ? String(vehicle.year) : '',
  color: vehicle?.color ?? '',
  message: request?.message ?? '',
});

const WANTED: Record<Field, string> = {
  name: 'your name',
  attending: 'how you are coming',
  registeredAs: 'the name on the registration',
  kind: 'what you drive',
  model: 'your vehicle’s model',
  year: 'your vehicle’s year (four digits)',
  color: 'your vehicle’s color',
  message: 'how the organizers would know you',
};

/** The request to save, or what to ask for again. */
export const readProfile = ({
  kind,
  model,
  year,
  color,
  ...about
}: ProfileFields): { profile: AskForAccess } | { problem: string } => {
  const result = AskForAccess.safeParse({
    ...about,
    vehicle:
      about.attending === 'passenger'
        ? null
        : { kind, model, year: Number(year), color },
  });
  if (result.success) return { profile: result.data };
  const wrong = new Set(result.error.issues.map(({ path }) => path.at(-1)));

  return {
    problem: `Check ${FIELDS.filter((field) => wrong.has(field))
      .map((field) => WANTED[field])
      .join(', ')}.`,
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
export const ProfileInputs = ({ fields }: { fields: ProfileFields }) => (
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
