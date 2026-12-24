/** What this device knows about trail reports, and what it still has to send. */
import type {
  Condition,
  NewReport,
  Report,
  ReportedObstacle,
  ReportFeed,
} from '@romp/shared';

/** A report made on this device, kept until the server no longer shows it. */
export type OwnReport = {
  id: string;
  report: NewReport;
  /** Whether the server has the report as it is now. */
  sent: boolean;
  photo: 'none' | 'waiting' | 'sent';
  deleting: boolean;
  /** Where the server put it, which may be an obstacle that was already close by. */
  obstacleId: string | null;
  /** Why the server refused it or its photo. Sending again would not help. */
  problem: string | null;
};

/** "Still like this" or a flag, on someone else's report. */
export type Reaction = { reportId: string; at: number; sent: boolean };

export type ReportState = {
  feed: ReportFeed | null;
  own: OwnReport[];
  confirmed: Reaction[];
  flagged: Reaction[];
  /** Reports whose author this person blocked. The server knows their others. */
  blocked: Reaction[];
  /** Reports whose photo is stored on this device. */
  photos: string[];
  /** They were told who sees a report before making the first one. */
  noticeSeen: boolean;
  /** The report a photo is being taken for, in case Android closes the app meanwhile. */
  photoFor: string | null;
};

export const noReports: ReportState = {
  feed: null,
  own: [],
  confirmed: [],
  flagged: [],
  blocked: [],
  photos: [],
  noticeSeen: false,
  photoFor: null,
};

export const conditions: readonly { value: Condition; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'hard', label: 'Hard' },
  { value: 'winch', label: 'Need a winch' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'clear', label: 'Clear now' },
];

export const conditionLabel = (condition: Condition) =>
  conditions.find(({ value }) => value === condition)?.label ?? condition;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const AGING_MS = 2 * HOUR_MS;
const OLD_MS = 6 * HOUR_MS;

export const reportAge = (at: number, now: number) => {
  const minutes = Math.floor((now - at) / MINUTE_MS);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);

  return days === 1 ? '1 day ago' : `${days} days ago`;
};

type Seen = Pick<Report, 'condition' | 'at' | 'confirmedAt'>;

type Times = Pick<Seen, 'at' | 'confirmedAt'>;

/** Since someone last saw it like this. */
const ageOf = ({ at, confirmedAt }: Times, now: number) =>
  now - Math.max(at, confirmedAt ?? 0);

export const minutesOld = (report: Times, now: number) =>
  Math.round(ageOf(report, now) / 60_000);

/** Thaw and frost change a trail within hours, so a report fades and then turns old. */
export const freshness = (
  report: Times,
  now: number,
): 'fresh' | 'aging' | 'old' => {
  const age = ageOf(report, now);
  if (age >= OLD_MS) return 'old';

  return age >= AGING_MS ? 'aging' : 'fresh';
};

/** "Hard, 25 min ago". Always with its age, and plainly marked once old. */
export const describeReport = (report: Seen, now: number) =>
  `${freshness(report, now) === 'old' ? 'Old report: ' : ''}${conditionLabel(report.condition)}, ${reportAge(report.at, now)}`;

/** "Still like this 5 min ago", or null if nobody has said so. */
export const describeConfirmations = (
  { confirmations, confirmedAt }: Pick<Report, 'confirmations' | 'confirmedAt'>,
  now: number,
) =>
  confirmedAt === null
    ? null
    : `Still like this ${reportAge(confirmedAt, now)}${confirmations > 1 ? ` (${confirmations} people)` : ''}`;

// Changes. Each returns the new state.
const changeOwn = (
  state: ReportState,
  id: string,
  change: (own: OwnReport) => OwnReport,
): ReportState => ({
  ...state,
  own: state.own.map((own) => (own.id === id ? change(own) : own)),
});

export const addReport = (
  state: ReportState,
  id: string,
  report: NewReport,
): ReportState => ({
  ...state,
  own: [
    ...state.own,
    {
      id,
      report,
      sent: false,
      photo: 'none',
      deleting: false,
      obstacleId: null,
      problem: null,
    },
  ],
});

const withName = (obstacle: ReportedObstacle, name: string) =>
  'placeId' in obstacle ? obstacle : { ...obstacle, name };

/** The condition and time stay: what someone saw does not change afterward. */
export const editReport = (
  state: ReportState,
  id: string,
  { note, name }: { note: string; name: string },
) =>
  changeOwn(state, id, (own) => ({
    ...own,
    sent: false,
    problem: null,
    report: {
      ...own.report,
      note: note.trim(),
      obstacle: withName(own.report.obstacle, name.trim()),
    },
  }));

export const photoAdded = (state: ReportState, id: string): ReportState => ({
  ...changeOwn(state, id, (own) => ({
    ...own,
    photo: 'waiting',
    problem: null,
  })),
  photos: [...new Set([...state.photos, id])],
});

export const forgetReport = (state: ReportState, id: string): ReportState => ({
  ...state,
  own: state.own.filter((own) => own.id !== id),
  feed: state.feed && {
    ...state.feed,
    reports: state.feed.reports.filter((report) => report.id !== id),
  },
});

/** Always asks the server too: an attempt that seemed to fail may have arrived. */
export const removeReport = (state: ReportState, id: string) =>
  changeOwn(state, id, (own) => ({ ...own, deleting: true }));

const react = (reactions: Reaction[], reportId: string, at: number) => [
  ...reactions.filter((reaction) => reaction.reportId !== reportId),
  { reportId, at, sent: false },
];

export const confirm = (state: ReportState, reportId: string, at: number) => ({
  ...state,
  confirmed: react(state.confirmed, reportId, at),
});

export const flag = (state: ReportState, reportId: string, at: number) => ({
  ...state,
  flagged: react(state.flagged, reportId, at),
});

export const block = (state: ReportState, reportId: string, at: number) => ({
  ...state,
  blocked: react(state.blocked, reportId, at),
});

/** Everything by people this person blocked, including what has not reached the server yet. */
export const blockedIds = ({ feed, blocked }: ReportState) =>
  new Set([
    ...blocked.map(({ reportId }) => reportId),
    ...(feed?.blocked ?? []),
  ]);

/** The next thing to send, leaving out what was already tried. Reports go before their photos. */
export type Task =
  | { type: 'delete' | 'photo'; key: string; id: string }
  | { type: 'report'; key: string; id: string; report: NewReport }
  | { type: 'confirm' | 'flag' | 'block'; key: string; id: string; at: number };

export const tasks = ({
  feed,
  own,
  confirmed,
  flagged,
  blocked,
}: ReportState): Task[] => {
  const reactions = { confirm: confirmed, flag: flagged, block: blocked };

  return [
    ...own.flatMap(({ id, report, sent, photo, deleting, problem }): Task[] => {
      if (deleting) return [{ type: 'delete', key: `delete:${id}`, id }];
      if (!sent)
        return problem
          ? []
          : [
              {
                type: 'report',
                // Changing the note makes it something new to send.
                key: `report:${id}:${JSON.stringify(report)}`,
                id,
                report,
              },
            ];

      // Without anywhere to store it, sending would only use up signal.
      return photo === 'waiting' && feed?.photos !== false
        ? [{ type: 'photo', key: `photo:${id}`, id }]
        : [];
    }),
    ...(['confirm', 'flag', 'block'] as const).flatMap((type) =>
      reactions[type]
        .filter(({ sent }) => !sent)
        .map(({ reportId, at }) => ({
          type,
          key: `${type}:${reportId}:${at}`,
          id: reportId,
          at,
        })),
    ),
  ];
};

const markSent = (
  reactions: Reaction[],
  { reportId, at }: Omit<Reaction, 'sent'>,
) =>
  reactions.map((reaction) =>
    reaction.reportId === reportId && reaction.at === at
      ? { ...reaction, sent: true }
      : reaction,
  );

/** After the server took it. Anything changed meanwhile still has to be sent. */
export const taskDone = (
  state: ReportState,
  task: Task,
  obstacleId: string | null = null,
): ReportState => {
  switch (task.type) {
    case 'delete':
      return forgetReport(state, task.id);
    case 'report':
      return changeOwn(state, task.id, (own) => ({
        ...own,
        obstacleId,
        sent: own.report === task.report,
      }));
    case 'photo':
      return changeOwn(state, task.id, (own) => ({ ...own, photo: 'sent' }));
    case 'confirm':
      return {
        ...state,
        confirmed: markSent(state.confirmed, {
          reportId: task.id,
          at: task.at,
        }),
      };
    case 'flag':
      return {
        ...state,
        flagged: markSent(state.flagged, { reportId: task.id, at: task.at }),
      };
    case 'block':
      return {
        ...state,
        blocked: markSent(state.blocked, { reportId: task.id, at: task.at }),
      };
  }
};

/** After the server refused it for good. */
export const taskRefused = (
  state: ReportState,
  task: Task,
  { message, missing }: { message: string; missing: boolean },
): ReportState => {
  if (task.type === 'confirm' || task.type === 'flag' || task.type === 'block')
    return taskDone(state, task);
  // An organizer may have removed it meanwhile.
  if (task.type === 'delete' || missing) return forgetReport(state, task.id);

  return changeOwn(state, task.id, (own) => ({
    ...own,
    problem: message,
    ...(task.type === 'photo' ? { photo: 'none' as const } : {}),
  }));
};

/** Takes a newer list, which was asked for after sending. Whatever is no longer in it is gone. */
export const takeFeed = (state: ReportState, feed: ReportFeed): ReportState => {
  const listed = new Set(feed.reports.map(({ id }) => id));
  const stillListed = ({ reportId }: Reaction) => listed.has(reportId);

  return {
    ...state,
    feed,
    own: state.own.filter(
      ({ id, sent, deleting, problem }) =>
        !sent || deleting || problem !== null || listed.has(id),
    ),
    confirmed: state.confirmed.filter(stillListed),
    flagged: state.flagged.filter(stillListed),
    // One not sent yet stays, or the server would never hear of it.
    blocked: state.blocked.filter(
      (reaction) => !reaction.sent || stillListed(reaction),
    ),
  };
};

const PHOTOS_KEPT = 40;

/** Which photos belong on this device, and which of them still have to be fetched. */
export const photosWanted = (state: ReportState) => {
  const { feed, own, flagged, photos } = state;
  const hidden = new Set([
    ...flagged.map(({ reportId }) => reportId),
    ...blockedIds(state),
  ]);
  const theirs = (feed?.reports ?? [])
    .filter(({ id, photo }) => photo && !hidden.has(id))
    .slice(0, PHOTOS_KEPT)
    .map(({ id }) => id);
  const ours = own
    .filter(({ photo, deleting }) => photo !== 'none' && !deleting)
    .map(({ id }) => id);
  const kept = new Set([...theirs, ...ours]);

  return {
    fetch: theirs.filter((id) => !photos.includes(id)),
    remove: photos.filter((id) => !kept.has(id)),
  };
};

const CONFIRM_AGAIN_MS = 30 * MINUTE_MS;

/** Someone else's report, and not one this person just confirmed. */
export const canConfirm = (
  { mine, confirmedByMe }: { mine: boolean; confirmedByMe: number | null },
  now: number,
) =>
  !mine && (confirmedByMe === null || now - confirmedByMe >= CONFIRM_AGAIN_MS);

const REMIND_MS = 3 * HOUR_MS;

/** The last report made here, while it is recent and still only one word. */
export const unfinishedReport = ({ own }: ReportState, now: number) =>
  own
    .filter(
      ({ report, photo, deleting }) =>
        !deleting &&
        photo === 'none' &&
        report.note === '' &&
        now - report.at < REMIND_MS,
    )
    .sort((a, b) => b.report.at - a.report.at)
    .at(0) ?? null;
