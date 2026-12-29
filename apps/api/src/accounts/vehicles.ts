import type { Vehicle } from '@romp/shared';

export const vehicleOf = (db: D1Database, userId: string) =>
  db
    .prepare('SELECT kind, year, model, color FROM vehicles WHERE user_id = ?')
    .bind(userId)
    .first<Vehicle>();

export const saveVehicle = (
  db: D1Database,
  userId: string,
  { kind, year, model, color }: Vehicle,
) =>
  db
    .prepare(
      `INSERT INTO vehicles (user_id, kind, year, model, color) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET kind = excluded.kind, year = excluded.year, model = excluded.model, color = excluded.color`,
    )
    .bind(userId, kind, year, model, color)
    .run();
