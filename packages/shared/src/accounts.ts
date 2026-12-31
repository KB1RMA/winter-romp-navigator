import { z } from 'zod';

/** Compared without regard to case, and otherwise exactly as written. */
export const EmailAddress = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter an email address, such as pat@example.com'));

/** From Apple's "Hide My Email". It gets our emails only if Apple was told which domain sends them. */
export const isRelay = (email: string) =>
  email.toLowerCase().endsWith('@privaterelay.appleid.com');

/** From an email. */
export const SignInCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6 digits from the email');

/** Companies people can sign in with. The ids are the sign-in library's. */
export const Provider = z.enum(['apple', 'google', 'facebook']);
export type Provider = z.infer<typeof Provider>;
export const PROVIDER_NAMES: Record<Provider, string> = {
  apple: 'Apple',
  google: 'Google',
  facebook: 'Facebook',
};

/** What this server is set up for. */
export type PasskeyPlatform = 'ios' | 'android';

export type SignInOptions = {
  email: boolean;
  providers: Provider[];
  /** The kinds of phone that can use a passkey here. Older servers do not say. */
  passkeys?: PasskeyPlatform[];
};

// What a phone answers with for a passkey, in WebAuthn's own names. Anything else is dropped.
const Encoded = z.string().max(2_000);
const passkeyResponse = <T extends z.ZodRawShape>(shape: T) =>
  z.object({
    response: z.object({
      id: Encoded,
      rawId: Encoded,
      type: z.literal('public-key'),
      clientExtensionResults: z.object({}).default({}),
      response: z.object({ clientDataJSON: Encoded, ...shape }),
    }),
  });

export const FinishPasskeySignIn = passkeyResponse({
  authenticatorData: Encoded,
  signature: Encoded,
  userHandle: Encoded.nullish().transform((value) => value ?? undefined),
});
export const NewPasskey = passkeyResponse({
  attestationObject: z.string().max(20_000),
  transports: z.array(z.string().max(20)).max(10).optional(),
});

// These have the names the sign-in library expects. Anything else it would take is left out.
/** The same answer for every address, registered or not. */
export const StartSignIn = z.object({
  email: EmailAddress,
  type: z.literal('sign-in'),
});
export const FinishSignIn = z.object({ email: EmailAddress, otp: SignInCode });
/** The library checks that these lead back to the app or this server. */
export const StartWithProvider = z.object({
  provider: Provider,
  callbackURL: z.string().max(500),
  errorCallbackURL: z.string().max(500).optional(),
});
export const DisconnectProvider = z.object({ accountId: z.string().max(100) });
export const StartEmailChange = z.object({ newEmail: EmailAddress });
export const FinishEmailChange = z.object({
  newEmail: EmailAddress,
  otp: SignInCode,
});

/**
 * Only people who have been let in have the map. Everyone else who signs in is waiting for
 * approval. With no answer, such as with no signal, an app keeps whatever it has.
 */
export type Access = { allowed: boolean };

/** Every Land Rover model line sold in the US, oldest families first. */
export const LAND_ROVER_MODELS = [
  'Series I',
  'Series II',
  'Series IIA',
  'Series III',
  'Defender 90',
  'Defender 110',
  'Defender 130',
  'Range Rover Classic',
  'Range Rover P38',
  'Range Rover',
  'Range Rover Sport',
  'Range Rover Evoque',
  'Range Rover Velar',
  'Discovery',
  'Discovery II',
  'Discovery 5',
  'Discovery Sport',
  'Freelander',
  'LR2',
  'LR3',
  'LR4',
] as const;

/** A Land Rover, one put together from more than one thing, or another make a member sponsors. */
export const VehicleKind = z.enum(['land-rover', 'hybrid', 'other-make']);
export type VehicleKind = z.infer<typeof VehicleKind>;

/**
 * What someone drives, in the registration form's own terms: year, model and color. The model
 * is free text, for hybrids and other makes. Sponsorship happens on the form: nothing here checks it.
 */
export const Vehicle = z.object({
  kind: VehicleKind.default('land-rover'),
  year: z.number().int().min(1945).max(2100),
  model: z.string().trim().min(1).max(40),
  color: z.string().trim().min(1).max(30),
});
export type Vehicle = z.output<typeof Vehicle>;

/** As the group sees it, e.g. "1995 Discovery, green". */
export const describeVehicle = ({
  year,
  model,
  color,
}: Pick<Vehicle, 'year' | 'model' | 'color'>) =>
  `${String(year)} ${model}, ${color}`;

/** One entry in the registration form: a vehicle and the party that comes with it. */
export type Registration = {
  id: number;
  year: number;
  name: string;
  vehicle: string;
  partySize: number;
};

/** What an account wants to be told. Everything, until they say otherwise. */
export type NotificationSettings = {
  /** Announcements, by push. */
  news: boolean;
  /** For administrators: someone asked to join, by push or email. */
  joinRequests: boolean;
  /** For administrators: a new account, by email. */
  signUps: boolean;
};

export const NotificationChanges = z.object({
  news: z.boolean().optional(),
  joinRequests: z.boolean().optional(),
  signUps: z.boolean().optional(),
});
export type NotificationChanges = z.output<typeof NotificationChanges>;

/** How someone comes to be at the event. Everyone there is on a registration, or sponsored by a member. */
export const Attending = z.enum(['registered', 'passenger', 'sponsored']);
export type Attending = z.infer<typeof Attending>;
export const ATTENDING_LABELS: Record<Attending, string> = {
  registered: 'I registered',
  passenger: "I'm riding with someone",
  sponsored: 'A member sponsors me',
};
/** What `registeredAs` holds for each, as an administrator reads it. */
export const REGISTERED_AS_LABELS: Record<Attending, string> = {
  registered: 'Registered as',
  passenger: 'Riding with',
  sponsored: 'Sponsored by',
};

/** Everything an administrator needs to recognize someone. All of it, so no request is a riddle. */
export const AskForAccess = z
  .object({
    name: z.string().trim().min(1).max(80),
    attending: Attending,
    /** The name on their registration, or of whoever brings or sponsors them. */
    registeredAs: z.string().trim().min(1).max(80),
    /** Null only for passengers. */
    vehicle: Vehicle.nullable(),
    message: z.string().trim().min(1).max(300),
  })
  .refine(
    ({ attending, vehicle }) => attending === 'passenger' || vehicle !== null,
    'Only passengers have no vehicle',
  );
export type AskForAccess = z.output<typeof AskForAccess>;
export type AccessRequestStatus = 'pending' | 'approved' | 'declined';
export type AccessRequest = {
  name: string;
  message: string;
  /** Null, empty or missing in requests from before these were asked for. */
  attending?: Attending | null;
  registeredAs?: string;
  status: AccessRequestStatus;
  createdAt: number;
};

/** A provider someone can sign in with. The id is for disconnecting it. */
export type Connection = { id: string; provider: Provider };

export type SavedPasskey = { id: string; createdAt: string };

export type Account = {
  /** The address proven to be theirs. Null for someone whose provider gave none it can prove. */
  email: string | null;
  /** First and last, from Apple or Google. Empty or missing if neither gave one. */
  name?: string;
  connections: Connection[];
  /**
   * Missing when this account cannot add one, from older servers, and from accounts this device
   * saved before them.
   */
  passkeys?: SavedPasskey[];
  administrator: boolean;
  /** Ids of their roles, and what those let them do. Missing from servers without roles. */
  roles?: string[];
  permissions?: Permission[];
  /** Missing from servers that cannot change them. */
  notifications?: NotificationSettings;
  /** The event the registrations and request are for. */
  year: number;
  registrations: Registration[];
  /** What they said they drive. Null until they say, and missing from older servers. */
  vehicle?: Vehicle | null;
  request: AccessRequest | null;
  access: Access;
};

// Administrators
/** The name is empty for someone who has signed in but not asked to join yet. */
export type PendingUser = AccessRequest & {
  userId: string;
  email: string | null;
  /** What they drive, as their group would see it. */
  vehicle?: string | null;
};

/** Those to answer: they have sent their profile, and nobody has replied. */
export const isWaiting = ({
  name,
  status,
}: Pick<PendingUser, 'name' | 'status'>) => status === 'pending' && name !== '';

/** Anyone with an account, for administrators to look up. */
export type RegisteredUser = {
  userId: string;
  email: string | null;
  /** From their registration, what they sent when asking to join, or Apple or Google. */
  name: string;
  vehicles: string[];
  /** `approved` covers everyone who is let in, whether by a role, a registration or an answer. */
  status: AccessRequestStatus;
  /** The id is for removing the role. Null for roles named in the server's settings. */
  roles: { id: number | null; role: string }[];
  createdAt: number;
};

export const ApproveAccess = z.object({
  /** Leave out to let in someone who has no registration of their own. */
  registrationId: z.number().int().positive().optional(),
});

export type RegistrationDetails = Registration & {
  entryId: string;
  email: string;
  users: { id: string; email: string | null; via: 'email' | 'administrator' }[];
};

export const RegistrationEntry = z.object({
  /** The form's own number for the entry, which stays the same when it is corrected. */
  entryId: z.string().trim().min(1).max(40),
  email: EmailAddress,
  name: z.string().trim().min(1).max(120),
  vehicle: z.string().trim().max(120).default(''),
  partySize: z.number().int().min(1).max(100).default(1),
});
export type RegistrationEntry = z.output<typeof RegistrationEntry>;

export const ImportRegistrations = z.object({
  year: z.number().int().min(2020).max(2100),
  entries: z
    .array(RegistrationEntry)
    .min(1)
    .max(2000)
    .refine(
      (entries) =>
        new Set(entries.map(({ entryId }) => entryId)).size === entries.length,
      'An entry id is repeated',
    ),
  /** Deletes entries that are not in the list, along with their links. */
  removeMissing: z.boolean().default(false),
  /** Reports what would change without changing it. */
  dryRun: z.boolean().default(false),
});
export type ImportRegistrations = z.output<typeof ImportRegistrations>;
export type ImportSummary = {
  added: number;
  updated: number;
  unchanged: number;
  /** Saved before, but not in this list. */
  missing: number;
};

/** One thing a role lets someone do. The rows in `permissions` are the same list. */
export type Permission =
  'moderate' | 'announce' | 'people' | 'roles' | 'simulate';
export type Role = { id: string; name: string; permissions: Permission[] };
/** Null id and time for those named in the server's settings, who stay. */
export type RoleMember = {
  id: number | null;
  email: string;
  role: string;
  addedAt: number | null;
};
export type Roles = { roles: Role[]; members: RoleMember[] };
export const GiveRole = z.object({
  email: EmailAddress,
  role: z.string().min(1).max(40),
});
