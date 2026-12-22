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

const name = z.string().trim().min(1).max(40);
const shortText = z.string().trim().max(40);

export const GroupDetails = z.object({
  name,
  /** How the group describes itself, e.g. "Series trucks" or "Beginners". */
  tag: shortText.default(''),
});
export const GroupUpdate = z
  .object({ name, tag: shortText, published: z.boolean() })
  .partial();
export type GroupUpdate = z.output<typeof GroupUpdate>;

export const MemberDetails = z.object({ name, truck: shortText.default('') });
export type MemberDetails = z.output<typeof MemberDetails>;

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
  /** Set while people nearby can ask to join. */
  nearby: { closesAt: number } | null;
  requests: JoinRequest[];
  members: Member[];
};

export type Membership = { memberId: string; token: string; group: GroupState };

/** What attendees outside a group see: never names or individual trucks. */
export type PublishedGroup = {
  id: string;
  name: string;
  tag: string;
  trucks: number;
  lat: number;
  lon: number;
  at: number;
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

export const NewAnnouncement = z.object({
  title: z.string().trim().min(1).max(80),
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
