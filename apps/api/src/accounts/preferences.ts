import type { NotificationChanges, NotificationSettings } from '@romp/shared';

export const notificationSettingsOf = async (
  db: D1Database,
  userId: string,
): Promise<NotificationSettings> => {
  const row = await db
    .prepare(
      `SELECT news, join_requests AS joinRequests, sign_ups AS signUps
       FROM notification_settings WHERE user_id = ?`,
    )
    .bind(userId)
    .first<Record<keyof NotificationSettings, number>>();

  return {
    news: row?.news !== 0,
    joinRequests: row?.joinRequests !== 0,
    signUps: row?.signUps !== 0,
  };
};

/**
 * Changes only what is given, so two devices changing different things both count. Their
 * phones keep a copy of the news choice: see saveDevice in ../push.
 */
export const saveNotificationSettings = (
  db: D1Database,
  userId: string,
  { news, joinRequests, signUps }: NotificationChanges,
) =>
  db.batch([
    db
      .prepare(
        `INSERT INTO notification_settings (user_id, news, join_requests, sign_ups)
         VALUES (?1, COALESCE(?2, 1), COALESCE(?3, 1), COALESCE(?4, 1))
         ON CONFLICT (user_id) DO UPDATE SET news = COALESCE(?2, news),
           join_requests = COALESCE(?3, join_requests), sign_ups = COALESCE(?4, sign_ups)`,
      )
      .bind(
        userId,
        ...[news, joinRequests, signUps].map((value) =>
          value === undefined ? null : Number(value),
        ),
      ),
    db
      .prepare(
        `UPDATE devices SET news = (SELECT news FROM notification_settings WHERE user_id = ?1)
         WHERE session_id IN (SELECT "id" FROM "session" WHERE "userId" = ?1)`,
      )
      .bind(userId),
  ]);
