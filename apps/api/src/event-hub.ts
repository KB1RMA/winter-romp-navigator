import type {
  Member,
  NearbyFix,
  NearbyGroup,
  OrganizerStats,
  PublishedGroup,
  SimulationStatus,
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

/** Apple rejects tokens over an hour old, and senders that make them more than every 20 minutes. */
const APPLE_TOKEN_MS = 40 * 60_000;

type AppleToken = { keyId: string; token: string; at: number };

export type TruckFix = {
  lat: number;
  lon: number;
  at: number;
  onTrails: boolean;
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
  simulated,
});

/** One instance for the whole event. Knows about groups, never about people. */
export class EventHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, report TEXT NOT NULL)',
    );
  }

  report(report: GroupReport) {
    this.ctx.storage.sql.exec(
      'INSERT INTO groups (id, report) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET report = excluded.report',
      report.id,
      JSON.stringify(report),
    );
  }

  remove(id: string) {
    this.ctx.storage.sql.exec('DELETE FROM groups WHERE id = ?', id);
  }

  publishedGroups(): PublishedGroup[] {
    return fresh(this.groups())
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
    return this.groups()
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

  private async simulation(): Promise<Simulation | null> {
    const saved = await this.ctx.storage.get<Simulation>('simulation');

    return saved && isRunning(saved, Date.now()) ? saved : null;
  }
}
