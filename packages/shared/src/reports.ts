import { z } from 'zod';

/** What a place on a trail is like, in the words people use on the radio. */
export const Condition = z.enum(
  ['easy', 'hard', 'winch', 'blocked', 'clear'],
  'Choose what it was like',
);
export type Condition = z.infer<typeof Condition>;

/** Two obstacles closer than this are taken to be the same one. */
export const SAME_OBSTACLE_METERS = 20;

/** Photos are shrunk on the device to fit both limits. */
export const PHOTO_MAX_PIXELS = 1280;
export const PHOTO_MAX_BYTES = 400_000;

/**
 * A place on the bundled map, or a spot someone added. The server has no map, so it only
 * knows a place by its id. An added spot has no name until someone types one.
 */
export const ReportedObstacle = z.union([
  z.object({ placeId: z.string().regex(/^[a-z0-9-]{1,80}$/) }),
  z.object({
    id: z.uuid(),
    name: z.string().trim().max(60).default(''),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  }),
]);
export type ReportedObstacle = z.output<typeof ReportedObstacle>;

/**
 * Sending the same report again changes its note and names its obstacle, and nothing else.
 * What someone saw, and when, stays as they reported it.
 */
export const NewReport = z.object({
  obstacle: ReportedObstacle,
  condition: Condition,
  note: z.string().trim().max(300).default(''),
  /** When they saw it, in epoch milliseconds. It may be sent much later. */
  at: z.number().int().positive(),
});
export type NewReport = z.output<typeof NewReport>;

export const ConfirmReport = z.object({ at: z.number().int().positive() });

/** How `Report.obstacleId` refers to a place on the bundled map. */
export const placeObstacleId = (placeId: string) => `place:${placeId}`;

/** The obstacle a report went to, which may be one that was already close by. */
export type SavedReport = { obstacleId: string };

/** One person's opinion. It says nothing about who that was. */
export type Report = {
  id: string;
  obstacleId: string;
  condition: Condition;
  note: string;
  photo: boolean;
  at: number;
  /** How many others said it was still like this, and when the last one did. */
  confirmations: number;
  confirmedAt: number | null;
  /** The note and photo are hidden until an organizer has looked at them. */
  flagged: boolean;
};

export type AddedObstacle = {
  id: string;
  name: string;
  lat: number;
  lon: number;
};

export type ReportFeed = {
  /** Goes up with every change. Send it back to hear only about newer ones. */
  version: number;
  /** Whether this server can store photos. */
  photos: boolean;
  obstacles: AddedObstacle[];
  /** Newest first, a few for each obstacle. */
  reports: Report[];
  /** Ids of reports by people this device blocked. Only sent to a device that says who it is. */
  blocked?: string[];
};

/** What organizers see: the hidden note and obstacle name too. */
export type FlaggedReport = Report & { obstacleName: string; flags: number };
