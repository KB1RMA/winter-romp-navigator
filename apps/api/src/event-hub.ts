import type {
  NearbyFix,
  NearbyGroup,
  OrganizerStats,
  PublishedGroup,
} from '@romp/shared';
import { DurableObject } from 'cloudflare:workers';
import { isOpenTo, type NearbyWindow } from './nearby';
import { signJwt } from './push/jwt';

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
    return this.freshGroups()
      .filter(({ published }) => published)
      .map(({ id, name, tag, trucks }) => ({
        id,
        name,
        tag,
        trucks: trucks.length,
        lat: average(trucks.map(({ lat }) => lat)),
        lon: average(trucks.map(({ lon }) => lon)),
        at: Math.max(...trucks.map(({ at }) => at)),
      }));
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
    const groups = this.freshGroups().map(({ id, name, tag, trucks }) => ({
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

  private freshGroups(): GroupReport[] {
    const cutoff = Date.now() - FRESH_MS;

    return this.groups()
      .map((group) => ({
        ...group,
        trucks: group.trucks.filter(({ at }) => at > cutoff),
      }))
      .filter(({ trucks }) => trucks.length > 0);
  }
}
