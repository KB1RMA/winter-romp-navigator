import {
  type AddedObstacle,
  type FlaggedReport,
  type NewReport,
  placeObstacleId,
  type Report,
  type ReportFeed,
  SAME_OBSTACLE_METERS,
} from '@romp/shared';

const HOUR_MS = 60 * 60_000;
/** Conditions change by the hour, so nobody needs these for longer than one event. */
export const KEPT_MS = 14 * 24 * HOUR_MS;
/** Room for a day's worth sent at once after hours without signal. */
const REPORTS_PER_HOUR = 20;
const SHOWN_PER_OBSTACLE = 10;
const SHOWN = 500;
/** One person cannot hide what another wrote. */
const FLAGS_TO_HIDE = 2;

const METERS_PER_DEGREE = 111_195;

const FLAGS =
  '(SELECT COUNT(*) FROM report_flags WHERE report_id = reports.id)';
const HIDDEN = `(reviewed = 0 AND ${FLAGS} >= ${FLAGS_TO_HIDE})`;
const COLUMNS = `reports.id, obstacle_id AS obstacleId, condition, note,
  photo_bytes IS NOT NULL AS photo, observed_at AS at, ${HIDDEN} AS flagged,
  (SELECT COUNT(*) FROM report_confirmations WHERE report_id = reports.id) AS confirmations,
  (SELECT MAX(confirmed_at) FROM report_confirmations WHERE report_id = reports.id) AS confirmedAt`;

type Row = Omit<Report, 'photo' | 'flagged'> & {
  photo: number;
  flagged: number;
};

const toReport = <T extends Row>({ photo, flagged, ...row }: T) => ({
  ...row,
  photo: photo === 1,
  flagged: flagged === 1,
});

/** Goes in the same batch as any change, or phones will not hear about it. */
const nextVersion = (db: D1Database) =>
  db.prepare(
    "UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = 'reports_version'",
  );

/** A name goes with the report of whoever gave it. */
const forgetName = (db: D1Database, reportId: string) =>
  db
    .prepare(
      `UPDATE obstacles SET name = '' WHERE (id, author) IN
         (SELECT obstacle_id, author FROM reports WHERE id = ?)`,
    )
    .bind(reportId);

const forgetUnusedObstacles = (db: D1Database) =>
  db.prepare(
    'DELETE FROM obstacles WHERE id NOT IN (SELECT obstacle_id FROM reports)',
  );

export const feedVersion = async (db: D1Database) =>
  Number(
    await db
      .prepare("SELECT value FROM settings WHERE key = 'reports_version'")
      .first<string>('value'),
  );

const loadFeed = async (
  db: D1Database,
): Promise<Pick<ReportFeed, 'obstacles' | 'reports'>> => {
  const [{ results: rows }, { results: obstacles }] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNS} FROM reports WHERE id IN (
           SELECT id FROM (
             SELECT id, ROW_NUMBER() OVER (PARTITION BY obstacle_id ORDER BY observed_at DESC) AS place
             FROM reports
           ) WHERE place <= ?
         ) ORDER BY observed_at DESC LIMIT ?`,
      )
      .bind(SHOWN_PER_OBSTACLE, SHOWN)
      .all<Row>(),
    db
      .prepare(
        `SELECT id, lat, lon,
           CASE WHEN EXISTS (
             SELECT 1 FROM reports
             WHERE obstacle_id = obstacles.id AND reports.author = obstacles.author AND ${HIDDEN}
           ) THEN '' ELSE name END AS name
         FROM obstacles WHERE id IN (SELECT obstacle_id FROM reports)`,
      )
      .all<AddedObstacle>(),
  ]);

  return {
    obstacles,
    // The condition stays: it is one of a few fixed words, and may be a warning.
    reports: rows
      .map(toReport)
      .map((report) =>
        report.flagged ? { ...report, note: '', photo: false } : report,
      ),
  };
};

let latest: { version: number; feed: ReturnType<typeof loadFeed> } | null =
  null;

/** Everyone gets the same answer, so it is worked out once per change rather than per phone. */
export const reportFeed = async (db: D1Database, version: number) => {
  if (latest?.version !== version) latest = { version, feed: loadFeed(db) };

  try {
    return await latest.feed;
  } catch (error) {
    latest = null;
    throw error;
  }
};

/** An obstacle already standing where someone wants to add one. */
const obstacleNear = async (
  db: D1Database,
  { lat, lon }: Pick<AddedObstacle, 'lat' | 'lon'>,
) => {
  const perLon = METERS_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const [dLat, dLon] = [
    SAME_OBSTACLE_METERS / METERS_PER_DEGREE,
    SAME_OBSTACLE_METERS / perLon,
  ];
  const { results } = await db
    .prepare(
      'SELECT id, lat, lon FROM obstacles WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?',
    )
    .bind(lat - dLat, lat + dLat, lon - dLon, lon + dLon)
    .all<Pick<AddedObstacle, 'id' | 'lat' | 'lon'>>();
  const [nearest] = results
    .map((other) => ({
      id: other.id,
      distance: Math.hypot(
        (other.lat - lat) * METERS_PER_DEGREE,
        (other.lon - lon) * perLon,
      ),
    }))
    .filter(({ distance }) => distance <= SAME_OBSTACLE_METERS)
    .sort((a, b) => a.distance - b.distance);

  return nearest?.id ?? null;
};

export const reportOf = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT author, obstacle_id AS obstacleId, photo_bytes IS NOT NULL AS photo, ${HIDDEN} AS hidden
       FROM reports WHERE id = ?`,
    )
    .bind(id)
    .first<{
      author: string;
      obstacleId: string;
      photo: number;
      hidden: number;
    }>();

/** Adds a report, or changes the note of one already sent. Null if this device sent too many. */
export const saveReport = async (
  db: D1Database,
  id: string,
  author: string,
  { obstacle, condition, note, at }: NewReport,
  now = Date.now(),
) => {
  const before = await reportOf(db, id);

  if (!before) {
    const sent = await db
      .prepare(
        'SELECT COUNT(*) AS sent FROM reports WHERE author = ? AND received_at > ?',
      )
      .bind(author, now - HOUR_MS)
      .first<number>('sent');
    if ((sent ?? 0) >= REPORTS_PER_HOUR) return null;
  }

  const added = 'placeId' in obstacle ? null : obstacle;
  const obstacleId =
    before?.obstacleId ??
    ('placeId' in obstacle
      ? placeObstacleId(obstacle.placeId)
      : ((await obstacleNear(db, obstacle)) ?? obstacle.id));

  await db.batch([
    ...(added
      ? [
          db
            .prepare(
              `INSERT INTO obstacles (id, name, lat, lon, author, created_at) VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT DO NOTHING`,
            )
            .bind(obstacleId, added.name, added.lat, added.lon, author, now),
          // Whoever named it can change the name. Anyone can name one that has none.
          db
            .prepare(
              `UPDATE obstacles SET name = ?1, author = ?2
               WHERE id = ?3 AND ?1 <> '' AND ?1 <> name AND (author = ?2 OR name = '')`,
            )
            .bind(added.name, author, obstacleId),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO reports (id, obstacle_id, condition, note, author, observed_at, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET note = excluded.note, reviewed = 0
         WHERE author = excluded.author`,
      )
      // A phone whose clock runs ahead must not look newer than it is.
      .bind(id, obstacleId, condition, note, author, Math.min(at, now), now),
    nextVersion(db),
  ]);

  return obstacleId;
};

export const deleteReport = (db: D1Database, id: string) =>
  db.batch([
    forgetName(db, id),
    db.prepare('DELETE FROM reports WHERE id = ?').bind(id),
    forgetUnusedObstacles(db),
    nextVersion(db),
  ]);

export const confirmReport = (
  db: D1Database,
  id: string,
  author: string,
  at: number,
) =>
  db.batch([
    db
      .prepare(
        `INSERT INTO report_confirmations (report_id, author, confirmed_at)
         SELECT id, ?2, MAX(observed_at, ?3) FROM reports WHERE id = ?1
         ON CONFLICT DO UPDATE SET confirmed_at = MAX(confirmed_at, excluded.confirmed_at)`,
      )
      .bind(id, author, Math.min(at, Date.now())),
    nextVersion(db),
  ]);

const addFlag = (db: D1Database, id: string, author: string) =>
  db
    .prepare(
      `INSERT INTO report_flags (report_id, author) SELECT id, ? FROM reports WHERE id = ?
       ON CONFLICT DO NOTHING`,
    )
    .bind(author, id);

export const flagReport = (db: D1Database, id: string, author: string) =>
  db.batch([addFlag(db, id, author), nextVersion(db)]);

/** Blocks whoever wrote this report, and flags it. */
export const blockAuthor = (db: D1Database, id: string, blocker: string) =>
  db.batch([
    db
      .prepare(
        `INSERT INTO report_blocks (blocker, blocked) SELECT ?, author FROM reports WHERE id = ?
         ON CONFLICT DO NOTHING`,
      )
      .bind(blocker, id),
    addFlag(db, id, blocker),
    nextVersion(db),
  ]);

/** Ids only: who wrote them stays here. */
export const blockedReports = async (db: D1Database, blocker: string) => {
  const { results } = await db
    .prepare(
      `SELECT id FROM reports
       WHERE author IN (SELECT blocked FROM report_blocks WHERE blocker = ?)`,
    )
    .bind(blocker)
    .all<{ id: string }>();

  return results.map(({ id }) => id);
};

/** What is stored in photos now, in bytes. */
export const photoBytes = async (db: D1Database) =>
  (await db
    .prepare('SELECT SUM(photo_bytes) AS total FROM reports')
    .first<number>('total')) ?? 0;

/** False if the report was deleted meanwhile. */
export const setPhoto = async (db: D1Database, id: string, bytes: number) => {
  const [saved] = await db.batch([
    db
      .prepare('UPDATE reports SET photo_bytes = ?, reviewed = 0 WHERE id = ?')
      .bind(bytes, id),
    nextVersion(db),
  ]);

  return (saved?.meta.changes ?? 0) > 0;
};

// Organizers
const forOrganizers = async (
  db: D1Database,
  where: string,
  order: string,
  limit: number,
): Promise<FlaggedReport[]> => {
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNS}, COALESCE(obstacles.name, '') AS obstacleName, ${FLAGS} AS flags
       FROM reports LEFT JOIN obstacles ON obstacles.id = obstacle_id
       ${where} ORDER BY ${order} LIMIT ?`,
    )
    .bind(limit)
    .all<Row & { obstacleName: string; flags: number }>();

  return results.map(toReport);
};

export const flaggedReports = (db: D1Database) =>
  forOrganizers(db, `WHERE ${FLAGS} > 0`, 'flags DESC, observed_at DESC', 100);

/** Flagged ones first, so the limit never cuts them off, then newest. Hidden ones included. */
export const everyReport = (db: D1Database) =>
  forOrganizers(db, '', `${FLAGS} > 0 DESC, observed_at DESC`, SHOWN);

/** Shows it again, whoever flags it from now on. */
export const keepReport = (db: D1Database, id: string) =>
  db.batch([
    db.prepare('UPDATE reports SET reviewed = 1 WHERE id = ?').bind(id),
    db.prepare('DELETE FROM report_flags WHERE report_id = ?').bind(id),
    nextVersion(db),
  ]);

/** For the daily clean-up. Photos go separately: see `purgePhotos`. */
export const expireReports = (db: D1Database, now: number) => [
  db.prepare('DELETE FROM reports WHERE received_at < ?').bind(now - KEPT_MS),
  forgetUnusedObstacles(db),
  db.prepare(
    'DELETE FROM report_blocks WHERE blocked NOT IN (SELECT author FROM reports)',
  ),
  nextVersion(db),
];
