import type {
  GroupState,
  GroupUpdate,
  Member,
  MemberDetails,
  Membership,
  Position,
} from '@romp/shared';
import { DurableObject } from 'cloudflare:workers';
import { hashToken, randomToken } from './security';

const HOUR_MS = 3_600_000;
/** Groups, and everything in them, are deleted after the long weekend. */
const GROUP_LIFETIME_MS = 5 * 24 * HOUR_MS;
const POSITION_LIFETIME_MS = 12 * HOUR_MS;
const MAX_MEMBERS = 60;

type Settings = {
  id: string;
  code: string;
  name: string;
  tag: string;
  published: boolean;
  expiresAt: number;
};
type MemberRow = {
  id: string;
  name: string;
  truck: string;
  joined_at: number;
  position: string | null;
};

/** One instance per group: its members, their latest positions, and their live connections. */
export class GroupRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.createTables();
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('ping', 'pong'),
    );
  }

  /** Returns null when the code is already in use. */
  async create(
    code: string,
    group: { name: string; tag: string },
    member: MemberDetails,
  ): Promise<Membership | null> {
    if (this.settings()) return null;
    const expiresAt = Date.now() + GROUP_LIFETIME_MS;
    this.saveSettings({
      id: crypto.randomUUID(),
      code,
      ...group,
      published: false,
      expiresAt,
    });
    await this.ctx.storage.setAlarm(Date.now() + HOUR_MS);

    return this.join(member);
  }

  async join(member: MemberDetails): Promise<Membership | null> {
    const token = randomToken();
    const tokenHash = await hashToken(token);
    if (!this.settings() || this.members().length >= MAX_MEMBERS) return null;
    const memberId = crypto.randomUUID();
    this.ctx.storage.sql.exec(
      'INSERT INTO members (id, name, truck, token_hash, joined_at) VALUES (?, ?, ?, ?, ?)',
      memberId,
      member.name,
      member.truck,
      tokenHash,
      Date.now(),
    );
    this.broadcast();

    const group = this.state();

    return group && { memberId, token, group };
  }

  /** Returns the member id a token belongs to, or null. */
  async authenticate(token: string): Promise<string | null> {
    return (
      this.ctx.storage.sql
        .exec<{ id: string }>(
          'SELECT id FROM members WHERE token_hash = ?',
          await hashToken(token),
        )
        .toArray()[0]?.id ?? null
    );
  }

  state(): GroupState | null {
    const settings = this.settings();
    if (!settings) return null;
    const { id, code, name, tag, published } = settings;

    return { id, code, name, tag, published, members: this.members() };
  }

  async updatePosition(memberId: string, position: Position) {
    // A phone with a wrong clock must not be able to pin a position in the future.
    const at = Math.min(position.at, Date.now());
    const current = this.members().find(({ id }) => id === memberId);
    if (!current || (current.position && current.position.at >= at)) return;
    this.ctx.storage.sql.exec(
      'UPDATE members SET position = ? WHERE id = ?',
      JSON.stringify({ ...position, at }),
      memberId,
    );
    await this.changed();
  }

  async clearPosition(memberId: string) {
    this.ctx.storage.sql.exec(
      'UPDATE members SET position = NULL WHERE id = ?',
      memberId,
    );
    await this.changed();
  }

  /** Only the leader may rename, tag or publish the group. */
  async update(
    memberId: string,
    changes: GroupUpdate,
  ): Promise<GroupState | null> {
    const settings = this.settings();
    const isLeader = this.members().some(
      ({ id, leader }) => leader && id === memberId,
    );
    if (!settings || !isLeader) return null;
    this.saveSettings({
      ...settings,
      name: changes.name ?? settings.name,
      tag: changes.tag ?? settings.tag,
      published: changes.published ?? settings.published,
    });
    await this.changed();

    return this.state();
  }

  async leave(memberId: string) {
    this.ctx.storage.sql.exec('DELETE FROM members WHERE id = ?', memberId);
    this.ctx.getWebSockets(memberId).forEach((socket) => {
      socket.close(4001, 'left');
    });
    if (this.members().length === 0) return this.destroy();
    await this.changed();
  }

  /** Opens a live connection. The Worker passes the member's token as a subprotocol. */
  override async fetch(request: Request): Promise<Response> {
    const token = request.headers
      .get('Sec-WebSocket-Protocol')
      ?.split(',')[1]
      ?.trim();
    const memberId = token ? await this.authenticate(token) : null;
    const { 0: client, 1: server } = new WebSocketPair();
    const accepted = {
      status: 101,
      webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': 'romp' },
    };

    if (!memberId) {
      // Apps can't see why a connection was refused, so open it and say why.
      server.accept();
      server.close(4001, 'not a member');

      return new Response(null, accepted);
    }

    this.ctx.acceptWebSocket(server, [memberId]);
    server.send(JSON.stringify(this.state()));

    return new Response(null, accepted);
  }

  override async alarm() {
    const settings = this.settings();
    if (!settings) return;
    if (settings.expiresAt <= Date.now()) return this.destroy();
    this.ctx.storage.sql.exec(
      "UPDATE members SET position = NULL WHERE json_extract(position, '$.at') < ?",
      Date.now() - POSITION_LIFETIME_MS,
    );
    await this.changed();
    await this.ctx.storage.setAlarm(Date.now() + HOUR_MS);
  }

  private async destroy() {
    const settings = this.settings();
    if (settings) await this.hub().remove(settings.id);
    this.ctx.getWebSockets().forEach((socket) => {
      socket.close(4002, 'ended');
    });
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.createTables();
  }

  private async changed() {
    this.broadcast();
    const settings = this.settings();
    if (!settings) return;
    const { id, name, tag, published } = settings;
    const [west = 0, south = 0, east = 0, north = 0] =
      this.env.TRAIL_BOUNDS.split(',').map(Number);
    const trucks = this.members().flatMap(({ position }) =>
      position
        ? [
            {
              lat: position.lat,
              lon: position.lon,
              at: position.at,
              onTrails:
                position.lon >= west &&
                position.lon <= east &&
                position.lat >= south &&
                position.lat <= north,
            },
          ]
        : [],
    );
    await this.hub().report({ id, name, tag, published, trucks });
  }

  private broadcast() {
    const message = JSON.stringify(this.state());
    this.ctx.getWebSockets().forEach((socket) => {
      try {
        socket.send(message);
      } catch {
        // Already closing; the phone reconnects on its own.
      }
    });
  }

  private hub() {
    return this.env.EVENT_HUB.getByName('event');
  }

  private members(): Member[] {
    return this.ctx.storage.sql
      .exec<MemberRow>(
        'SELECT id, name, truck, joined_at, position FROM members ORDER BY joined_at, rowid',
      )
      .toArray()
      .map(({ id, name, truck, position }, index) => ({
        id,
        name,
        truck,
        // The longest-standing member leads, so leadership passes on when a leader leaves.
        leader: index === 0,
        position: position ? (JSON.parse(position) as Position) : null,
      }));
  }

  private settings(): Settings | null {
    const row = this.ctx.storage.sql
      .exec<{ value: string }>('SELECT value FROM settings')
      .toArray()[0];

    return row ? (JSON.parse(row.value) as Settings) : null;
  }

  private saveSettings(settings: Settings) {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO settings (id, value) VALUES (1, ?)',
      JSON.stringify(settings),
    );
  }

  private createTables() {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        truck TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        joined_at INTEGER NOT NULL,
        position TEXT
      );
    `);
  }
}
