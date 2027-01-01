import {
  type AdminGroup,
  type FlaggedGroup,
  isRough,
  type Member,
  type NearbyFix,
  type NearbyGroup,
  type OrganizerStats,
  type PublishedGroup,
  type SimulationStatus,
} from '@romp/shared';
import { DurableObject } from 'cloudflare:workers';
import { isOpenTo, type NearbyWindow } from './nearby';
import { signJwt } from './push/jwt';
import {
  isRunning,
  type Simulation,
  simulatedMembers,
  simulatedReports,
  statusOf,
} from './simulation';

/** A truck that has gone quiet this long no longer counts. */
export const FRESH_MS = 15 * 60_000;

/** One person cannot hide someone else's group. */
const FLAGS_TO_HIDE = 2;

/** Apple rejects tokens over an hour old, and senders that make them more than every 20 minutes. */
const APPLE_TOKEN_MS = 40 * 60_000;

type AppleToken = { keyId: string; token: string; at: number };

export type TruckFix = {
  lat: number;
  lon: number;
  at: number;
  onTrails: boolean;
  /** Never leaves the Worker. Missing from reports saved before it was kept, which is the same as unknown. */
  accuracy?: number | null;
};
export type GroupReport = {
  id: string;
  /** Finds the group's Durable Object without its code. Never leaves the Worker. */
  room: string;
  name: string;
  tag: string;
  published: boolean;
  nearby: NearbyWindow | null;
  trucks: TruckFix[];
};

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Groups with someone who shared lately, counting only those trucks. */
const fresh = <T extends { trucks: { at: number }[] }>(groups: T[]) => {
  const cutoff = Date.now() - FRESH_MS;

  return groups
    .map((group) => ({
      ...group,
      trucks: group.trucks.filter(({ at }) => at > cutoff),
    }))
    .filter(({ trucks }) => trucks.length > 0);
};

const publish = (
  {
    id,
    name,
    tag,
    trucks,
  }: Pick<GroupReport, 'id' | 'name' | 'tag'> & {
    trucks: Omit<TruckFix, 'onTrails'>[];
  },
  simulated: boolean,
): PublishedGroup => ({
  id,
  name,
  tag,
  trucks: trucks.length,
  lat: average(trucks.map(({ lat }) => lat)),
  lon: average(trucks.map(({ lon }) => lon)),
  at: Math.max(...trucks.map(({ at }) => at)),
  // An average of positions is at most as far off as the average of their errors.
  approximate: isRough({
    accuracy: average(trucks.map(({ accuracy }) => accuracy ?? Infinity)),
  }),
  simulated,
});

/** One instance for the whole event. Knows about groups, never about people. */
export class EventHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, report TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS group_flags (
        group_id TEXT NOT NULL,
        author TEXT NOT NULL,
        PRIMARY KEY (group_id, author)
      );
      -- What organizers decided. The kept name and tag go once the group changes either.
      CREATE TABLE IF NOT EXISTS moderation (
        group_id TEXT PRIMARY KEY,
        removed INTEGER NOT NULL DEFAULT 0,
        kept_name TEXT,
        kept_tag TEXT
      );
    `);
  }

  report(report: GroupReport) {
    this.ctx.storage.sql.exec(
      'INSERT INTO groups (id, report) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET report = excluded.report',
      report.id,
      JSON.stringify(report),
    );
    this.ctx.storage.sql.exec(
      `UPDATE moderation SET kept_name = NULL, kept_tag = NULL
       WHERE group_id = ? AND (kept_name <> ? OR kept_tag <> ?)`,
      report.id,
      report.name,
      report.tag,
    );
  }

  remove(id: string) {
    this.ctx.storage.sql.exec('DELETE FROM groups WHERE id = ?', id);
    this.ctx.storage.sql.exec('DELETE FROM group_flags WHERE group_id = ?', id);
    this.ctx.storage.sql.exec('DELETE FROM moderation WHERE group_id = ?', id);
  }

  /** False when there is no such group. */
  flag(id: string, author: string): boolean {
    if (!this.has(id)) return false;
    // Nothing is added while what an organizer kept is still there.
    this.ctx.storage.sql.exec(
      `INSERT INTO group_flags (group_id, author)
       SELECT ?1, ?2 WHERE NOT EXISTS (
         SELECT 1 FROM moderation WHERE group_id = ?1 AND kept_name IS NOT NULL
       )
       ON CONFLICT DO NOTHING`,
      id,
      author,
    );

    return true;
  }

  /** Clears the flags, and ignores new ones until the name or tag changes. */
  keep(id: string): boolean {
    const group = this.groups().find((other) => other.id === id);
    if (!group) return false;
    this.ctx.storage.sql.exec('DELETE FROM group_flags WHERE group_id = ?', id);
    this.ctx.storage.sql.exec(
      `INSERT INTO moderation (group_id, kept_name, kept_tag) VALUES (?, ?, ?)
       ON CONFLICT (group_id) DO UPDATE
       SET kept_name = excluded.kept_name, kept_tag = excluded.kept_tag`,
      id,
      group.name,
      group.tag,
    );

    return true;
  }

  /** Hides the group from people outside it for as long as it exists. */
  hide(id: string): boolean {
    if (!this.has(id)) return false;
    this.ctx.storage.sql.exec(
      `INSERT INTO moderation (group_id, removed) VALUES (?, 1)
       ON CONFLICT (group_id) DO UPDATE SET removed = 1`,
      id,
    );

    return true;
  }

  flaggedGroups(): FlaggedGroup[] {
    const moderated = this.moderated();

    return this.groups()
      .flatMap(({ id, name, tag }) => {
        const found = moderated.get(id);

        return found ? [{ id, name, tag, ...found }] : [];
      })
      .sort((a, b) => b.flags - a.flags);
  }

  /** Counts only: positions stay here. Simulated groups are marked, and listed after real ones. */
  async allGroups(): Promise<AdminGroup[]> {
    const moderated = this.moderated();
    const cutoff = Date.now() - FRESH_MS;
    const summaries = (
      groups: (Pick<GroupReport, 'id' | 'name' | 'tag' | 'published'> & {
        trucks: TruckFix[];
      })[],
      simulated: boolean,
    ): AdminGroup[] =>
      groups
        .map(({ id, name, tag, published, trucks }) => {
          const sharing = trucks.filter(({ at }) => at > cutoff);
          const { flags = 0, removed = false } = moderated.get(id) ?? {};

          return {
            id,
            name,
            tag,
            published,
            sharing: sharing.length,
            onTrails: sharing.filter(({ onTrails }) => onTrails).length,
            at: sharing.length
              ? Math.max(...sharing.map(({ at }) => at))
              : null,
            flags,
            removed,
            simulated,
          };
        })
        .filter(
          ({ published, sharing, flags, removed }) =>
            published || sharing > 0 || flags > 0 || removed,
        )
        .sort((a, b) => a.name.localeCompare(b.name));
    const simulation = await this.simulation();

    return [
      ...summaries(this.groups(), false),
      ...(simulation
        ? summaries(
            // Every attendee can see them. They never count as trucks on the trails.
            simulatedReports(simulation, Date.now()).map((group) => ({
              ...group,
              published: true,
              trucks: group.trucks.map((truck) => ({
                ...truck,
                onTrails: false,
              })),
            })),
            true,
          )
        : []),
    ];
  }

  publishedGroups(): PublishedGroup[] {
    return fresh(this.visibleGroups())
      .filter(({ published }) => published)
      .map((group) => publish(group, false));
  }

  // Simulations are kept apart from real groups, so they never reach the counts below.
  /** Replaces the one already running, if any. */
  async startSimulation(simulation: Simulation): Promise<SimulationStatus> {
    await this.ctx.storage.put<Simulation>('simulation', simulation);
    await this.ctx.storage.setAlarm(simulation.endsAt);

    return statusOf(simulation);
  }

  async stopSimulation() {
    await this.ctx.storage.delete('simulation');
    await this.ctx.storage.deleteAlarm();
  }

  async simulationStatus(): Promise<SimulationStatus | null> {
    const simulation = await this.simulation();

    return simulation && statusOf(simulation);
  }

  async simulatedGroups(): Promise<PublishedGroup[]> {
    const simulation = await this.simulation();

    return simulation
      ? fresh(simulatedReports(simulation, Date.now())).map((group) =>
          publish(group, true),
        )
      : [];
  }

  async simulatedMembers(groupId: string): Promise<Member[]> {
    const simulation = await this.simulation();

    return simulation?.groupId === groupId
      ? simulatedMembers(simulation, Date.now())
      : [];
  }

  /** Only simulations set one. Deletes the finished simulation, and its routes with it. */
  override async alarm() {
    const simulation = await this.simulation();
    if (simulation) await this.ctx.storage.setAlarm(simulation.endsAt);
    else await this.stopSimulation();
  }

  nearbyGroups(fix: NearbyFix): NearbyGroup[] {
    return this.visibleGroups()
      .filter(({ nearby }) => nearby && isOpenTo(nearby, fix))
      .map(({ id, name, tag }) => ({ id, name, tag }));
  }

  roomOf(id: string): string | null {
    return this.groups().find((group) => group.id === id)?.room ?? null;
  }

  stats(): OrganizerStats {
    const groups = fresh(this.groups()).map(({ id, name, tag, trucks }) => ({
      id,
      name,
      tag,
      sharing: trucks.length,
      onTrails: trucks.filter(({ onTrails }) => onTrails).length,
    }));

    return {
      trucksSharing: groups.reduce((sum, { sharing }) => sum + sharing, 0),
      trucksOnTrails: groups.reduce((sum, { onTrails }) => sum + onTrails, 0),
      groups,
    };
  }

  /** Kept here because there is only one hub, so every sender shares one token. */
  async appleToken(): Promise<string> {
    const { APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID } = this.env;
    if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID)
      throw new Error('Apple push is not set up');

    return this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get<AppleToken>('apple-token');
      const at = Date.now();
      if (saved?.keyId === APNS_KEY_ID && at - saved.at < APPLE_TOKEN_MS)
        return saved.token;

      const token = await signJwt(
        'ES256',
        APNS_KEY,
        { kid: APNS_KEY_ID },
        { iss: APNS_TEAM_ID, iat: Math.floor(at / 1000) },
      );
      await this.ctx.storage.put<AppleToken>('apple-token', {
        keyId: APNS_KEY_ID,
        token,
        at,
      });

      return token;
    });
  }

  private groups(): GroupReport[] {
    return this.ctx.storage.sql
      .exec<{ report: string }>('SELECT report FROM groups')
      .toArray()
      .map(({ report }) => JSON.parse(report) as GroupReport);
  }

  private has(id: string) {
    return this.groups().some((group) => group.id === id);
  }

  /** Groups with any flag, and those an organizer removed. */
  private moderated(): Map<string, { flags: number; removed: boolean }> {
    const rows = this.ctx.storage.sql
      .exec<{ id: string; flags: number; removed: number }>(
        `SELECT group_id AS id, SUM(flag) AS flags, MAX(removed) AS removed FROM (
           SELECT group_id, 1 AS flag, 0 AS removed FROM group_flags
           UNION ALL
           SELECT group_id, 0, 1 FROM moderation WHERE removed = 1
         ) GROUP BY group_id`,
      )
      .toArray();

    return new Map(
      rows.map(({ id, flags, removed }) => [
        id,
        { flags, removed: removed === 1 },
      ]),
    );
  }

  /** What people outside a group may be shown. */
  private visibleGroups(): GroupReport[] {
    const moderated = this.moderated();

    return this.groups().filter(({ id }) => {
      const found = moderated.get(id);

      return !found || (!found.removed && found.flags < FLAGS_TO_HIDE);
    });
  }

  private async simulation(): Promise<Simulation | null> {
    const saved = await this.ctx.storage.get<Simulation>('simulation');

    return saved && isRunning(saved, Date.now()) ? saved : null;
  }
}
