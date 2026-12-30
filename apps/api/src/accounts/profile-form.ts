/** The account page's version of the app's profile form. It has no scripts, so the server checks it. */
import {
  type Account,
  AskForAccess,
  ATTENDING_LABELS,
  LAND_ROVER_MODELS,
  type VehicleKind,
} from '@romp/shared';
import { escape } from '../../../../packages/shared/src/page.ts';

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

const select = (
  name: Field,
  label: string,
  options: [value: string, label: string][],
  chosen: string,
) =>
  `<label for="${name}">${label}</label><select id="${name}" name="${name}" required>${options
    .map(
      ([value, text]) =>
        `<option value="${value}"${value === chosen ? ' selected' : ''}>${escape(text)}</option>`,
    )
    .join('')}</select>`;

const input = (name: Field, label: string, value: string, attributes: string) =>
  `<label for="${name}">${label}</label><input id="${name}" name="${name}" value="${escape(value)}" ${attributes}>`;

/** A hidden field cannot be `required`, or a passenger could not send this. The server checks. */
const STYLE =
  '<style>form:has(option[value=passenger]:checked) fieldset { display: none; }</style>';

/** The inside of the form. */
export const profileInputs = (fields: ProfileFields) => `${STYLE}
${input('name', 'Your name', fields.name, 'autocomplete="name" maxlength="80" required')}
${select('attending', 'At the Romp', [['', 'Choose'], ...Object.entries(ATTENDING_LABELS)], fields.attending)}
${input('registeredAs', 'Name on the registration', fields.registeredAs, 'maxlength="80" aria-describedby="whose" required')}
<p class="hint" id="whose">If you ride with someone, or a member sponsors you, give their name.</p>
<fieldset><legend>Your vehicle</legend>
${select('kind', 'Kind', Object.entries(VEHICLE_KINDS), fields.kind)}
${input('model', 'Model, or make and model', fields.model, 'list="models" maxlength="40"')}
${input('year', 'Year', fields.year, 'inputmode="numeric" pattern="(19|20)[0-9]{2}" maxlength="4"')}
${input('color', 'Color', fields.color, 'maxlength="30"')}
<datalist id="models">${LAND_ROVER_MODELS.map((model) => `<option value="${model}">`).join('')}</datalist>
</fieldset>
<label for="message">How would the organizers know you?</label><textarea id="message" name="message" rows="4" maxlength="300" aria-describedby="about" required>${escape(fields.message)}</textarea>
<p class="hint" id="about">Where you’re from, past Romps, your club, or the name you go by online.</p>`;
