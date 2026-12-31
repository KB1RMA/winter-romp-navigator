/**
 * What people type into forms, and what the API gets from it. The app, the web map and the account
 * page all check with these, so they agree on what is right and on how to say what is not. Fields
 * hold text, as an input does. The API's own schemas are what these turn into.
 */
import { z } from 'zod';
import {
  AskForAccess,
  type Attending,
  EmailAddress,
  SignInCode,
  Vehicle,
  VehicleKind,
} from './accounts.ts';
import {
  CODE_PATTERN,
  GroupDetails,
  HAM_BANDS,
  type HamBand,
  inBand,
  JoinGroup,
  NewAnnouncement,
  type Radio,
} from './event.ts';
import { Condition, NewReport } from './reports.ts';

export const AnnouncementForm = NewAnnouncement.extend({
  body: NewAnnouncement.shape.body.unwrap(),
});
export const EmailForm = z.object({ email: EmailAddress });
export const CodeForm = z.object({ code: SignInCode });

/** A group's code as someone types it. */
export const GroupCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    CODE_PATTERN,
    'Check the code: it has 6 characters, and never 0, O, 1, I, L or U.',
  );
export const GroupCodeForm = z.object({ code: GroupCode });
/** For a browser, which only watches. */
export const WatchForm = GroupCodeForm.extend({ name: JoinGroup.shape.name });

/** What someone has picked so far. The frequency is still text while they type it. */
export type RadioFields = {
  kind: 'none' | 'gmrs' | HamBand;
  channel: number;
  frequency: string;
};

const readFrequency = (typed: string, band: HamBand) => {
  const text = typed.trim().replace(',', '.');
  const mhz = Number(text);

  return /^\d+(\.\d{1,5})?$/.test(text) && inBand(mhz, band) ? mhz : null;
};

export const RadioForm = z
  .object({
    kind: z.enum(['none', 'gmrs', '2m', '70cm']),
    channel: z.number(),
    frequency: z.string(),
  })
  .transform(({ kind, channel, frequency }, context): Radio | null => {
    if (kind === 'none') return null;
    if (kind === 'gmrs') return { service: 'gmrs', channel };
    const mhz = readFrequency(frequency, kind);
    if (mhz !== null) return { service: 'ham', mhz };
    const { from, to } = HAM_BANDS[kind];
    context.addIssue({
      code: 'custom',
      path: ['frequency'],
      message: `Enter a ${kind} frequency from ${String(from)} to ${String(to)} MHz, such as ${kind === '2m' ? '146.520' : '446.000'}.`,
    });

    // eslint-disable-next-line @typescript-eslint/no-unsafe-never -- how Zod says a transform failed
    return z.NEVER;
  })
  // The API's own rules, such as which channels a group may use.
  .pipe(GroupDetails.shape.radio.unwrap());

export const GroupForm = z.object({
  name: GroupDetails.shape.name,
  tag: GroupDetails.shape.tag.unwrap(),
  radio: RadioForm,
});
export type GroupFields = z.input<typeof GroupForm>;

/** What the vehicle fields hold. Empty where nothing is known. */
export type VehicleFields = {
  kind: VehicleKind;
  year: string;
  model: string;
  color: string;
};

export const VehicleForm = z.object({
  kind: VehicleKind,
  model: Vehicle.shape.model,
  year: z
    .string()
    .trim()
    .regex(/^\d{4}$/)
    .transform(Number)
    .pipe(Vehicle.shape.year),
  color: Vehicle.shape.color,
});

/** For a form of its own, with the fields in the same place as in `ProfileForm`. */
export const OwnVehicleForm = z.object({ vehicle: VehicleForm });

/** Someone who has not registered has nothing to send yet. Empty until they choose. */
export type AttendingChoice = Attending | 'not-yet' | '';

/** What the form that asks to join holds. */
export type ProfileFields = {
  name: string;
  attending: AttendingChoice;
  registeredAs: string;
  vehicle: VehicleFields;
  message: string;
};

/** Passengers have none, and the rest must say. */
export const needsVehicle = (choice: AttendingChoice) =>
  choice === 'registered' || choice === 'sponsored';

const REGISTERED_AS: Record<AttendingChoice, string> = {
  registered: 'the name on your registration',
  passenger: 'who you’re riding with',
  sponsored: 'who sponsors you',
  'not-yet': '',
  '': '',
};

const About = z.object({
  name: AskForAccess.shape.name,
  attending: AskForAccess.shape.attending,
  registeredAs: AskForAccess.shape.registeredAs,
});

/** Each part to ask for, in the order of the form, and how to ask. */
const wanted = (attending: AttendingChoice): [path: string, text: string][] => [
  ['name', 'your name'],
  ['attending', 'how you’re coming'],
  ['registeredAs', REGISTERED_AS[attending]],
  ['vehicle.kind', 'what you drive'],
  ['vehicle.model', 'your vehicle’s model'],
  ['vehicle.year', 'your vehicle’s year (four digits)'],
  ['vehicle.color', 'your vehicle’s color'],
  ['message', 'how the organizers would know you'],
];

/** The request to send. Each problem's message is a part still to fill in, in the form's order. */
export const ProfileForm = z
  .custom<ProfileFields>((value) => typeof value === 'object' && value !== null)
  .transform((fields, context): AskForAccess => {
    const drives = needsVehicle(fields.attending);
    const result = About.extend({
      vehicle: drives ? VehicleForm : z.unknown().transform(() => null),
      message: AskForAccess.shape.message,
    }).safeParse(fields);
    if (result.success) return result.data;
    const wrong = new Set(
      result.error.issues.map(({ path }) => path.join('.')),
    );
    wanted(fields.attending)
      .filter(([path, text]) => wrong.has(path) && text)
      .forEach(([path, message]) => {
        context.addIssue({ code: 'custom', path: path.split('.'), message });
      });

    // eslint-disable-next-line @typescript-eslint/no-unsafe-never -- how Zod says a transform failed
    return z.NEVER;
  });

/** What is still to fill in, in the order of the form. */
export const missingFrom = (fields: ProfileFields) =>
  ProfileForm.safeParse(fields).error?.issues.map(({ message }) => message) ??
  [];

/** Reports a place from a browser. How long ago stands for the time, which is worked out on sending. */
export const ReportForm = z.object({
  /** Empty until they choose, which is never sent. */
  condition: z.union([Condition, z.literal('')]).pipe(Condition),
  minutesAgo: z.number().int().nonnegative(),
  note: NewReport.shape.note.unwrap(),
});

/** Changes to a report already made: nothing in it has to be filled in. */
export const ReportDetailsForm = z.object({
  note: NewReport.shape.note.unwrap(),
  name: z.string().trim().max(60),
});

/** A track recorded on a phone. It stays there. */
export const TrackForm = z.object({
  name: z.string().trim().min(1, 'Name the trail').max(60),
  difficulty: z.enum(['easy', 'moderate', 'hard']).nullable(),
  oneWay: z.boolean(),
  notes: z.string(),
});
export type TrackDetails = z.output<typeof TrackForm>;
