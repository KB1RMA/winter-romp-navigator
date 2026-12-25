/** One position as the phone reported it, before the app judges it. */
export type GpsFix = {
  kind: 'fix';
  /** When the position was taken. */
  at: number;
  /** When the app got it. */
  seenAt: number;
  lat: number;
  lon: number;
  /** In meters. iOS reports an invalid position with a negative one. */
  accuracy: number | null;
  /** Meters per second. */
  speed: number | null;
  heading: number | null;
  altitude: number | null;
  altitudeAccuracy: number | null;
  simulated: boolean;
};

/** What became of a position that was due to go to the group. */
export type ShareResult = {
  kind: 'share';
  seenAt: number;
  accuracy: number | null;
  /** Held back when it was too vague to share. */
  outcome: 'sent' | 'failed' | 'held back';
};

export type GpsEntry = GpsFix | ShareResult;

export type Precision = 'precise' | 'approximate' | 'not allowed';

export type GpsStats = {
  /** The last 5 minutes, oldest first. */
  fixes: GpsFix[];
  lastShare: ShareResult | null;
};

const WINDOW_MS = 5 * 60_000;
const RATE_MS = 30_000;

export const emptyGpsStats: GpsStats = { fixes: [], lastShare: null };

/** Gives back the same stats for a position that came twice, once for the map and once for sharing. */
export const addGpsEntry = (stats: GpsStats, entry: GpsEntry): GpsStats => {
  if (entry.kind === 'share') return { ...stats, lastShare: entry };
  if (stats.fixes.some(({ at }) => at === entry.at)) return stats;

  return {
    ...stats,
    fixes: [
      ...stats.fixes.filter(({ seenAt }) => entry.seenAt - seenAt <= WINDOW_MS),
      entry,
    ],
  };
};

const isValid = (accuracy: number | null): accuracy is number =>
  accuracy !== null && accuracy >= 0;

const describeError = (accuracy: number | null) => {
  if (accuracy === null) return 'error unknown';

  return isValid(accuracy) ? `±${Math.round(accuracy)} m` : 'invalid position';
};

const describeAge = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1_000));

  return seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

const MPH = 2.236_936;

const describeMovement = ({ speed, heading, altitudeAccuracy }: GpsFix) =>
  [
    speed === null || speed < 0 ? 'No speed' : `${Math.round(speed * MPH)} mph`,
    heading === null || heading < 0
      ? 'no heading'
      : `heading ${Math.round(heading)}°`,
    isValid(altitudeAccuracy)
      ? `altitude ±${Math.round(altitudeAccuracy)} m`
      : 'no altitude',
  ].join(', ');

const describeRecent = (fixes: GpsFix[], now: number) => {
  const errors = fixes.map(({ accuracy }) => accuracy).filter(isValid);
  const bad = fixes.length - errors.length;
  const times = [...fixes.map(({ seenAt }) => seenAt), now];
  const gaps = times.slice(1).map((time, index) => time - (times[index] ?? 0));

  return [
    `${fixes.filter(({ seenAt }) => now - seenAt <= RATE_MS).length} positions in the last 30 s`,
    `Last 5 min: ${[
      ...(errors.length > 0
        ? [`worst ±${Math.round(Math.max(...errors))} m`]
        : []),
      `longest gap ${describeAge(Math.max(...gaps))}`,
      ...(bad > 0 ? [`${bad} without a usable error`] : []),
    ].join(', ')}`,
  ];
};

const describeSharing = (last: ShareResult | null, now: number) =>
  last
    ? `Sharing: ${last.outcome} ${describeAge(now - last.seenAt)} ago, ${describeError(last.accuracy)}`
    : 'Sharing: nothing sent yet';

/** Lines to read off the screen, or to photograph. */
export const describeGps = (
  { fixes, lastShare }: GpsStats,
  {
    now,
    precision,
    sharing,
    place,
  }: {
    now: number;
    precision: Precision | null;
    sharing: boolean;
    /** Which trail the app thinks this is, or why it can't tell. */
    place: { title: string; detail: string | null };
  },
): string[] => {
  const recent = fixes.filter(({ seenAt }) => now - seenAt <= WINDOW_MS);
  const last = recent.at(-1);

  return [
    ...(last
      ? [
          `GPS ${describeError(last.accuracy)}, ${describeAge(now - last.at)} old`,
          ...(last.simulated ? ['SIMULATED position'] : []),
          ...describeRecent(recent, now),
          describeMovement(last),
        ]
      : ['No GPS position in the last 5 min']),
    ...(precision ? [`Location access: ${precision}`] : []),
    `Trail: ${[place.title, place.detail].filter(Boolean).join('. ')}`,
    sharing ? describeSharing(lastShare, now) : 'Not sharing',
  ];
};

const COLUMNS = [
  'what',
  'received',
  'taken',
  'lat',
  'lon',
  'error_m',
  'speed_mps',
  'heading',
  'altitude_m',
  'altitude_error_m',
  'simulated',
];

const toRow = (entry: GpsEntry) => {
  const received = new Date(entry.seenAt).toISOString();

  return entry.kind === 'share'
    ? [entry.outcome, received, null, null, null, entry.accuracy]
    : [
        'position',
        received,
        new Date(entry.at).toISOString(),
        entry.lat,
        entry.lon,
        entry.accuracy,
        entry.speed,
        entry.heading,
        entry.altitude,
        entry.altitudeAccuracy,
        entry.simulated ? 'yes' : 'no',
      ];
};

/** For a spreadsheet. Numbers are as the phone gave them, so invalid ones are negative. */
export const toGpsCsv = (entries: GpsEntry[]) =>
  [
    COLUMNS,
    ...entries.map((entry) => {
      const row = toRow(entry);

      return COLUMNS.map((_, index) => row[index] ?? '');
    }),
  ]
    .map((row) => row.join(','))
    .join('\n');
