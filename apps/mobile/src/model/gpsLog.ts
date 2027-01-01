const FEET = 3.28084;

/** What the system knows about a position beyond what every phone reports. From `modules/device-load`, on iOS only. */
export type GpsDetails = {
  /** When the position this describes was measured. */
  at: number | null;
  /** Meters above sea level. */
  altitude: number | null;
  /** Meters per second. */
  speedAccuracy: number | null;
  /** Degrees. */
  courseAccuracy: number | null;
  /** From a receiver connected to the device, not its own. */
  accessory: boolean;
  /** Location is allowed at any time, not only while using the app. */
  always: boolean;
  precise: boolean;
  /** From 0 to 1. Null where there is none, as in a simulator. */
  battery: number | null;
  charging: boolean;
  lowPower: boolean;
};

export type GpsFix = {
  at: number;
  lat: number;
  lon: number;
  accuracy: number | null;
  altitudeAccuracy: number | null;
  speed: number | null;
  heading: number | null;
  simulated: boolean;
};

type BatteryReading = { at: number; level: number; charging: boolean };

/** Everything since the stats were switched on, small enough to keep for hours. */
export type GpsLog = {
  latest: GpsFix | null;
  details: GpsDetails | null;
  /** The newest fixes, oldest first. */
  recent: Pick<GpsFix, 'at' | 'accuracy'>[];
  /** Where the battery was when it was last plugged in or unplugged, or measuring began. */
  batteryStart: BatteryReading | null;
  battery: BatteryReading | null;
  sent: number;
  failed: number;
  lastSentAt: number | null;
};

const RECENT = 60;

export const emptyGpsLog: GpsLog = {
  latest: null,
  details: null,
  recent: [],
  batteryStart: null,
  battery: null,
  sent: 0,
  failed: 0,
  lastSentAt: null,
};

/** `now` is when it was read: a position may be older than the battery level that came with it. */
export const addFix = (
  log: GpsLog,
  fix: GpsFix,
  details: GpsDetails | null,
  now: number,
): GpsLog => {
  // Sharing and an open map each get the same fix.
  if (log.latest && fix.at <= log.latest.at) return log;
  const battery =
    details?.battery == null
      ? log.battery
      : { at: now, level: details.battery, charging: details.charging };

  return {
    ...log,
    latest: fix,
    details,
    recent: [...log.recent, { at: fix.at, accuracy: fix.accuracy }].slice(
      -RECENT,
    ),
    battery,
    batteryStart:
      log.batteryStart && log.batteryStart.charging === battery?.charging
        ? log.batteryStart
        : battery,
  };
};

export const addSent = (log: GpsLog, arrived: boolean, now: number): GpsLog =>
  arrived
    ? { ...log, sent: log.sent + 1, lastSentAt: now }
    : { ...log, failed: log.failed + 1 };

const MPH = 2.236936;
/** Details within this of a fix are about that fix. */
const SAME_FIX_MS = 1_000;

const duration = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1_000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);

  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

const length = (meters: number) =>
  `${Math.round(meters)} m (${Math.round(meters * FEET)} ft)`;

const give = (value: number | null | undefined, unit: string) =>
  value == null ? '' : ` ±${Math.round(value)}${unit}`;

const describeRecent = (recent: GpsLog['recent']) => {
  const gaps = recent
    .slice(1)
    .map(({ at }, index) => at - (recent[index]?.at ?? at));
  if (gaps.length === 0) return [];
  const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const errors = recent.flatMap(({ accuracy }) =>
    accuracy === null ? [] : [Math.round(accuracy)],
  );

  return [
    `Last ${recent.length}: every ${(average / 1_000).toFixed(1)} s, longest wait ${duration(Math.max(...gaps))}`,
    ...(errors.length > 0
      ? [`Error from ${Math.min(...errors)} to ${Math.max(...errors)} m`]
      : []),
  ];
};

const describeBattery = ({ battery, batteryStart, details }: GpsLog) => {
  if (!battery || !batteryStart) return [];
  const change = Math.round((battery.level - batteryStart.level) * 100);
  const state = battery.charging ? 'charging' : 'not charging';

  return [
    `Battery ${Math.round(battery.level * 100)}%, ${state}${details?.lowPower ? ', low power mode' : ''}`,
    `Battery change: ${change > 0 ? '+' : ''}${change}% in ${duration(battery.at - batteryStart.at)}`,
  ];
};

const describeFix = (fix: GpsFix, details: GpsDetails | null, now: number) => [
  `Fix ${duration(now - fix.at)} old, error ${fix.accuracy === null ? 'unknown' : `±${length(fix.accuracy)}`}`,
  ...(fix.simulated ? ['SIMULATED, not a real position'] : []),
  ...(details?.accessory ? ['From a connected GPS receiver'] : []),
  `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)}`,
  ...(details?.altitude == null
    ? []
    : [
        `Altitude ${length(details.altitude)}${give(fix.altitudeAccuracy, ' m')}`,
      ]),
  [
    fix.speed === null
      ? 'Speed unknown'
      : `Speed ${Math.round(fix.speed * MPH)}${give(details?.speedAccuracy == null ? null : details.speedAccuracy * MPH, '')} mph`,
    fix.heading === null
      ? 'heading unknown'
      : `heading ${Math.round(fix.heading)}°${give(details?.courseAccuracy, '°')}`,
  ].join(', '),
];

/** What keeps positions coming. How exact each asks for is set in `services/location.ts`. */
export type GpsUse = {
  screen: boolean;
  sharing: boolean;
  recording: boolean;
};

const describeUse = ({ screen, sharing, recording }: GpsUse) => {
  const uses = [
    ...(screen ? ['this screen'] : []),
    ...(sharing ? ['sharing'] : []),
    ...(recording ? ['recording'] : []),
  ];

  return uses.length > 0
    ? `In use by: ${uses.join(', ')}`
    : 'Nothing is asking for positions';
};

/** Lines to read off the screen, or to photograph. */
export const describeGps = (
  log: GpsLog,
  use: GpsUse,
  now: number,
): string[] => {
  const { latest, sent, failed, lastSentAt } = log;
  // The system may still be on an older fix, whose details are not about this one.
  const details =
    latest &&
    log.details?.at != null &&
    Math.abs(log.details.at - latest.at) < SAME_FIX_MS
      ? log.details
      : null;

  return [
    ...(latest ? describeFix(latest, details, now) : ['No position yet']),
    ...describeRecent(log.recent),
    describeUse(use),
    ...(use.sharing || sent + failed > 0
      ? [
          `Sent to group ${sent}×, ${failed} failed${lastSentAt === null ? '' : `, last ${duration(now - lastSentAt)} ago`}`,
        ]
      : []),
    ...(log.details
      ? [
          `Allowed ${log.details.always ? 'always' : 'while using'}, ${log.details.precise ? 'precise' : 'approximate only'}`,
        ]
      : []),
    ...describeBattery(log),
  ];
};
