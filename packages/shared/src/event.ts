/** Groups, positions, simulations, news and notifications at the event. */
import { z } from 'zod';

/** Six letters or digits. No 0/O, 1/I/L or U: codes get read aloud over the radio. */
export const CODE_PATTERN = /^[2-9A-HJKMNP-TV-Z]{6}$/;

/** Where a position came from. Radio gateways can report on a member's behalf later. */
export const PositionSource = z.enum(['app', 'aprs', 'mesh']);

export const Position = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().nullable().default(null),
  heading: z.number().min(0).max(360).nullable().default(null),
  /** Meters per second. */
  speed: z.number().nonnegative().nullable().default(null),
  /** When the fix was taken, in epoch milliseconds. */
  at: z.number().int().positive(),
  source: PositionSource.default('app'),
});
export type Position = z.output<typeof Position>;

const name = z.string().trim().min(1, 'Enter a name').max(40);
const shortText = z.string().trim().max(40);

/** The event keeps this GMRS/FRS channel for emergencies, so no group may use it. */
export const EMERGENCY_CHANNEL = 20;
export const LAST_CHANNEL = 22;

/** US amateur bands, in MHz. */
export const HAM_BANDS = {
  '2m': { from: 144, to: 148 },
  '70cm': { from: 420, to: 450 },
} as const;
export type HamBand = keyof typeof HAM_BANDS;

export const inBand = (mhz: number, band: HamBand) =>
  mhz >= HAM_BANDS[band].from && mhz <= HAM_BANDS[band].to;

/** What a group talks on. Ham is simplex: everyone on one frequency. */
export const Radio = z.discriminatedUnion('service', [
  z.object({
    service: z.literal('gmrs'),
    channel: z
      .number()
      .int()
      .min(1)
      .max(LAST_CHANNEL)
      .refine((channel) => channel !== EMERGENCY_CHANNEL),
  }),
  z.object({
    service: z.literal('ham'),
    mhz: z.number().refine((mhz) => inBand(mhz, '2m') || inBand(mhz, '70cm')),
  }),
]);
export type Radio = z.output<typeof Radio>;

export const GroupDetails = z.object({
  name,
  /** How the group describes itself, e.g. "Series trucks" or "Beginners". */
  tag: shortText.default(''),
  radio: Radio.nullable().default(null),
});
export type GroupDetails = z.output<typeof GroupDetails>;
export const GroupUpdate = z
  .object({
    name,
    tag: shortText,
    published: z.boolean(),
    radio: Radio.nullable(),
  })
  .partial();
export type GroupUpdate = z.output<typeof GroupUpdate>;

/** Long enough for any vehicle `describeVehicle` can write. */
const truck = z.string().trim().max(80);

export const MemberDetails = z.object({ name, truck: truck.default('') });
export type MemberDetails = z.output<typeof MemberDetails>;

/** What a member may change about themselves once they are in. */
export const MemberUpdate = z.object({ truck });

/** A browser only watches: it shares no position and never leads the group. */
export const JoinGroup = MemberDetails.extend({
  watching: z.boolean().optional(),
});
export type JoinGroup = z.output<typeof JoinGroup>;

export const CreateGroup = z.object({
  group: GroupDetails,
  member: MemberDetails,
});

/**
 * Where a phone is, to find groups close by. Fixes too rough to mean "nearby" are refused,
 * such as those from a phone that shares only its approximate location.
 */
export const NearbyFix = Position.pick({ lat: true, lon: true }).extend({
  accuracy: z.number().nonnegative().max(100).nullable().default(null),
});
export type NearbyFix = z.output<typeof NearbyFix>;

export const AskToJoin = z.object({
  member: MemberDetails,
  position: NearbyFix,
});

/** All that people nearby see of a group that lets them ask to join. */
export type NearbyGroup = { id: string; name: string; tag: string };

/** The token is the asker's alone, and opens nothing until a member admits them. */
export type JoinTicket = { token: string; expiresAt: number };

export type JoinStatus =
  | { status: 'pending'; expiresAt: number }
  | { status: 'declined' }
  | { status: 'admitted'; membership: Membership };

/** Someone nearby waiting to be admitted, as members see them. */
export type JoinRequest = {
  id: string;
  name: string;
  truck: string;
  expiresAt: number;
};

export type Member = {
  id: string;
  name: string;
  truck: string;
  leader: boolean;
  /** Joined from a browser, to watch. Missing from servers that don't say. */
  watching?: boolean;
  /** Made up by a simulation. Always mark these wherever they appear. */
  simulated: boolean;
  position: Position | null;
};

export type GroupState = {
  /** Public, and the same as in PublishedGroup. The code is what lets people in. */
  id: string;
  code: string;
  name: string;
  tag: string;
  /** Whether every attendee can see where this group is. */
  published: boolean;
  /** Only members see this. */
  radio: Radio | null;
  /** Set while people nearby can ask to join. */
  nearby: { closesAt: number } | null;
  requests: JoinRequest[];
  members: Member[];
};

export type Membership = { memberId: string; token: string; group: GroupState };

/**
 * What arrives over a group's live connection. The whole group comes first and after anything
 * else changes. A truck moving sends only that member's position.
 */
export type LiveMessage =
  | { type: 'group'; group: GroupState }
  | { type: 'position'; memberId: string; position: Position | null };

/** What attendees outside a group see: never names or individual trucks. */
export type PublishedGroup = {
  id: string;
  name: string;
  tag: string;
  trucks: number;
  lat: number;
  lon: number;
  at: number;
  /**
   * The center may be too far off to tell which trail the group is on. Never says how far, or
   * because of whom. Missing from servers that don't say.
   */
  approximate?: boolean | undefined;
  /** Made up by a simulation. Always mark these wherever they appear. */
  simulated: boolean;
};

const LngLat = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
export type LngLat = z.output<typeof LngLat>;

/** Drawn in the direction to drive. Trucks turn back at the end unless it is one-way. */
export const SimulatedRoute = z.object({
  line: z.array(LngLat).min(2).max(1000),
  oneWay: z.boolean(),
});
export type SimulatedRoute = z.output<typeof SimulatedRoute>;

/** The app sends the routes, because the server has no map. */
export const StartSimulation = z.object({
  groups: z.number().int().min(3).max(6),
  minutes: z.number().int().min(5).max(120),
  routes: z.array(SimulatedRoute).min(1).max(8),
  /** Adds simulated members to this group too, for its own members only. */
  groupCode: z.string().regex(CODE_PATTERN).nullable().default(null),
});
export type StartSimulation = z.output<typeof StartSimulation>;

export type SimulationStatus = {
  endsAt: number;
  groups: number;
  /** How many were added to the organizer's own group. */
  members: number;
};

export type OrganizerStats = {
  trucksOnTrails: number;
  trucksSharing: number;
  groups: {
    id: string;
    name: string;
    tag: string;
    onTrails: number;
    sharing: number;
  }[];
};

/**
 * Every current group, as organizers see it. Like everyone outside a group, they get no member
 * names, positions or code.
 */
export type AdminGroup = {
  id: string;
  name: string;
  tag: string;
  /** Whether every attendee can see where this group is. */
  published: boolean;
  sharing: number;
  onTrails: number;
  /** The newest position among those counted. Null when nobody shared lately. */
  at: number | null;
  flags: number;
  removed: boolean;
  /** Made up by a simulation. Always mark these, and there is nothing to moderate. */
  simulated: boolean;
};

/** A group someone reported, or an organizer removed, as organizers see it. */
export type FlaggedGroup = {
  id: string;
  name: string;
  tag: string;
  flags: number;
  /** Hidden from people outside it for as long as it exists. */
  removed: boolean;
};

export const NewAnnouncement = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(80),
  body: z.string().trim().max(500).default(''),
});
export type Announcement = {
  id: number;
  title: string;
  body: string;
  createdAt: number;
};

/** Apple and Google each issue their own tokens; ours go straight to them. */
export const PushDevice = z.discriminatedUnion('platform', [
  z.object({
    platform: z.literal('ios'),
    token: z.string().regex(/^[0-9a-f]{64,200}$/i),
    /** Builds installed from Xcode use Apple's test service. */
    sandbox: z.boolean(),
  }),
  z.object({
    platform: z.literal('android'),
    token: z.string().regex(/^[\w:-]{20,1000}$/),
  }),
]);
export type PushDevice = z.infer<typeof PushDevice>;
