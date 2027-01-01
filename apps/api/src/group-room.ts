import {
  isRough,
  isShareable,
  type GroupDetails,
  type GroupState,
  type GroupUpdate,
  type JoinGroup,
  type JoinRequest,
  type JoinStatus,
  type JoinTicket,
  type LiveMessage,
  type Member,
  type MemberDetails,
  type Membership,
  type NearbyFix,
  type Position,
  type Radio,
} from '@romp/shared';
import { DurableObject } from 'cloudflare:workers';
import {
  isOpenTo,
  MAX_PENDING,
  type NearbyWindow,
  REQUEST_MS,
  roughly,
  WINDOW_MS,
} from './nearby';
import { hashToken, randomToken } from './security';

const HOUR_MS = 3_600_000;
/** Groups, and everything in them, are deleted after the long weekend. */
const GROUP_LIFETIME_MS = 5 * 24 * HOUR_MS;
const POSITION_LIFETIME_MS = 12 * HOUR_MS;
const MAX_MEMBERS = 60;
/** Browsers watching, counted apart so they never crowd out a truck. */
const MAX_WATCHERS = 20;

type Settings = {
  id: string;
  code: string;
  name: string;
  tag: string;
  published: boolean;
  expiresAt: number;
  /** This and `nearby` are missing from groups made before they existed. */
  radio?: Radio | null;
  /** Lets people close by ask to join. */
  nearby?: (NearbyWindow & { openedBy: string }) | null;
};
type MemberRow = {
  id: string;
  name: string;
  truck: string;
  joined_at: number;
  position: string | null;
  watching: number;
};

const liveMessage = (message: LiveMessage) => JSON.stringify(message);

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
    group: GroupDetails,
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

  async join(member: JoinGroup): Promise<Membership | null> {
    const token = randomToken();
    const tokenHash = await hashToken(token);
    if (!this.settings() || this.isFull(member.watching)) return null;
    const memberId = this.addMember(member, tokenHash);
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
    const { id, code, name, tag, published, radio = null } = settings;
    const window = this.openWindow();

    return {
      id,
      code,
      name,
      tag,
      published,
      radio,
      nearby: window && { closesAt: window.closesAt },
      requests: this.requests(),
      members: this.members(),
    };
  }

  /** Lets people close by ask to join for a while. Opening again moves the spot and restarts the clock. */
  async openNearby(
    memberId: string,
    fix: NearbyFix,
  ): Promise<GroupState | null> {
    const settings = this.settings();
    if (!settings) return null;
    const closesAt = Date.now() + WINDOW_MS;
    this.saveSettings({
      ...settings,
      nearby: { ...roughly(fix), closesAt, openedBy: memberId },
    });
    await this.wakeBy(closesAt);
    await this.changed();

    return this.state();
  }

  /** Also turns away everyone still waiting. */
  async closeNearby() {
    this.forgetWindow();
    this.ctx.storage.sql.exec(
      "UPDATE requests SET declined = 1, name = '', truck = ''",
    );
    await this.changed();
  }

  /**
   * Keeps only a hash of the asker's token, which becomes their membership token if a
   * member admits them. Their position is checked and never stored.
   */
  async ask(
    member: MemberDetails,
    fix: NearbyFix,
  ): Promise<JoinTicket | 'closed' | 'busy'> {
    const token = randomToken();
    const tokenHash = await hashToken(token);
    const window = this.openWindow();
    if (!window || !isOpenTo(window, fix)) return 'closed';
    if (this.isFull() || this.requests().length >= MAX_PENDING) return 'busy';
    const expiresAt = Date.now() + REQUEST_MS;
    this.ctx.storage.sql.exec(
      'INSERT INTO requests (id, name, truck, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)',
      crypto.randomUUID(),
      member.name,
      member.truck,
      tokenHash,
      expiresAt,
    );
    this.broadcast();
    await this.wakeBy(expiresAt);

    return { token, expiresAt };
  }

  /** Returns null when the token matches nothing, or the request ran out. */
  async joinStatus(token: string): Promise<JoinStatus | null> {
    const memberId = await this.authenticate(token);
    const group = this.state();
    if (memberId && group)
      return { status: 'admitted', membership: { memberId, token, group } };
    const request = this.ctx.storage.sql
      .exec<{ declined: number; expires_at: number }>(
        'SELECT declined, expires_at FROM requests WHERE token_hash = ? AND expires_at > ?',
        await hashToken(token),
        Date.now(),
      )
      .toArray()[0];
    if (!request) return null;

    return request.declined
      ? { status: 'declined' }
      : { status: 'pending', expiresAt: request.expires_at };
  }

  /** Someone admitted just before they gave up leaves again. */
  async cancelRequest(token: string) {
    const memberId = await this.authenticate(token);
    if (memberId) return this.leave(memberId);
    this.ctx.storage.sql.exec(
      'DELETE FROM requests WHERE token_hash = ?',
      await hashToken(token),
    );
    this.broadcast();
  }

  admit(requestId: string): 'admitted' | 'gone' | 'full' {
    const request = this.ctx.storage.sql
      .exec<{ name: string; truck: string; token_hash: string }>(
        'SELECT name, truck, token_hash FROM requests WHERE id = ? AND declined = 0 AND expires_at > ?',
        requestId,
        Date.now(),
      )
      .toArray()[0];
    if (!request) return 'gone';
    if (this.isFull()) return 'full';
    this.addMember(request, request.token_hash);
    this.ctx.storage.sql.exec('DELETE FROM requests WHERE id = ?', requestId);
    this.broadcast();

    return 'admitted';
  }

  decline(requestId: string) {
    this.ctx.storage.sql.exec(
      "UPDATE requests SET declined = 1, name = '', truck = '' WHERE id = ?",
      requestId,
    );
    this.broadcast();
  }

  /** Drops what older apps still send: a phone's position too far off to show anyone. The last good one keeps aging. */
  async updatePosition(memberId: string, position: Position) {
    if (position.source === 'app' && !isShareable(position)) return;
    // A phone with a wrong clock must not be able to pin a position in the future.
    const at = Math.min(position.at, Date.now());
    const current = this.members().find(({ id }) => id === memberId);
    if (!current || (current.position && current.position.at >= at)) return;
    await this.move(memberId, { ...position, at });
  }

  async clearPosition(memberId: string) {
    await this.move(memberId, null);
  }

  /** A member's own vehicle, which they may change while in the group. */
  setTruck(memberId: string, truck: string): GroupState | null {
    this.ctx.storage.sql.exec(
      'UPDATE members SET truck = ? WHERE id = ?',
      truck,
      memberId,
    );
    this.broadcast();

    return this.state();
  }

  /** Only the leader may rename, tag or publish the group. */
  async update(
    memberId: string,
    changes: GroupUpdate,
  ): Promise<GroupState | null> {
    const settings = this.settings();
    if (!settings || !this.isLeader(memberId)) return null;
    this.saveSettings({
      ...settings,
      name: changes.name ?? settings.name,
      tag: changes.tag ?? settings.tag,
      published: changes.published ?? settings.published,
      // Null means they stopped using one, so it isn't the same as leaving it out.
      radio:
        changes.radio === undefined ? (settings.radio ?? null) : changes.radio,
    });
    await this.changed();

    return this.state();
  }

  /** The leader may put someone out, which to their phone is the same as leaving. */
  async remove(
    leaderId: string,
    memberId: string,
  ): Promise<'removed' | 'forbidden' | 'gone'> {
    if (!this.isLeader(leaderId)) return 'forbidden';
    if (!this.members().some(({ id }) => id === memberId)) return 'gone';
    await this.leave(memberId);

    return 'removed';
  }

  async leave(memberId: string) {
    this.ctx.storage.sql.exec('DELETE FROM members WHERE id = ?', memberId);
    this.ctx.getWebSockets(memberId).forEach((socket) => {
      socket.close(4001, 'left');
    });
    // Watching alone doesn't keep a group going.
    if (this.members().every(({ watching }) => watching)) return this.destroy();
    // The window holds roughly where they are, so it goes with them.
    if (this.settings()?.nearby?.openedBy === memberId) this.forgetWindow();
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
    const group = this.state();
    if (group) server.send(liveMessage({ type: 'group', group }));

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
    this.ctx.storage.sql.exec(
      'DELETE FROM requests WHERE expires_at <= ?',
      Date.now(),
    );
    if (!this.openWindow()) this.forgetWindow();
    await this.changed();
    await this.ctx.storage.setAlarm(
      Math.min(
        Date.now() + HOUR_MS,
        this.openWindow()?.closesAt ?? Infinity,
        ...this.expiries(),
      ),
    );
  }

  /** Brings the next clean-up forward if it is planned for later than this. */
  private async wakeBy(at: number) {
    const planned = await this.ctx.storage.getAlarm();
    if (planned === null || planned > at) await this.ctx.storage.setAlarm(at);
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

  /** Tells the group about one truck only: these are most of what changes. */
  private async move(memberId: string, position: Position | null) {
    this.ctx.storage.sql.exec(
      'UPDATE members SET position = ? WHERE id = ?',
      position && JSON.stringify(position),
      memberId,
    );
    this.send({ type: 'position', memberId, position });
    await this.report();
  }

  /** For any other change, the group gets everything again. */
  private async changed() {
    this.broadcast();
    await this.report();
  }

  /** Tells the event-wide view what it may know about this group. */
  private async report() {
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
              rough: isRough(position),
              onTrails:
                position.lon >= west &&
                position.lon <= east &&
                position.lat >= south &&
                position.lat <= north,
            },
          ]
        : [],
    );
    const window = this.openWindow();
    await this.hub().report({
      id,
      room: this.ctx.id.toString(),
      name,
      tag,
      published,
      nearby: window && {
        lat: window.lat,
        lon: window.lon,
        closesAt: window.closesAt,
      },
      trucks,
    });
  }

  private broadcast() {
    const group = this.state();
    if (group) this.send({ type: 'group', group });
  }

  private send(content: LiveMessage) {
    const message = liveMessage(content);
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

  private openWindow() {
    const window = this.settings()?.nearby;

    return window && window.closesAt > Date.now() ? window : null;
  }

  private forgetWindow() {
    const settings = this.settings();
    if (settings?.nearby) this.saveSettings({ ...settings, nearby: null });
  }

  private requests(): JoinRequest[] {
    return this.ctx.storage.sql
      .exec<{ id: string; name: string; truck: string; expires_at: number }>(
        'SELECT id, name, truck, expires_at FROM requests WHERE declined = 0 AND expires_at > ? ORDER BY expires_at, rowid',
        Date.now(),
      )
      .toArray()
      .map(({ expires_at: expiresAt, ...request }) => ({
        ...request,
        expiresAt,
      }));
  }

  /** Declined requests count too: they are kept until then so the asker can be told. */
  private expiries(): number[] {
    return this.ctx.storage.sql
      .exec<{ expires_at: number }>('SELECT expires_at FROM requests')
      .toArray()
      .map(({ expires_at: expiresAt }) => expiresAt);
  }

  private isLeader(memberId: string) {
    return this.members().some(({ id, leader }) => leader && id === memberId);
  }

  private isFull(watching = false) {
    return (
      this.members().filter((member) => Boolean(member.watching) === watching)
        .length >= (watching ? MAX_WATCHERS : MAX_MEMBERS)
    );
  }

  private addMember(
    { name, truck, watching = false }: JoinGroup,
    tokenHash: string,
  ) {
    const memberId = crypto.randomUUID();
    this.ctx.storage.sql.exec(
      'INSERT INTO members (id, name, truck, token_hash, joined_at, watching) VALUES (?, ?, ?, ?, ?, ?)',
      memberId,
      name,
      truck,
      tokenHash,
      Date.now(),
      watching ? 1 : 0,
    );

    return memberId;
  }

  private members(): Member[] {
    const rows = this.ctx.storage.sql
      .exec<MemberRow>(
        'SELECT id, name, truck, joined_at, position, watching FROM members ORDER BY joined_at, rowid',
      )
      .toArray();
    // The longest-standing truck leads, so leadership passes on when a leader leaves.
    const leader = rows.find(({ watching }) => !watching)?.id;

    return rows.map(({ id, name, truck, position, watching }) => ({
      id,
      name,
      truck,
      leader: id === leader,
      watching: watching === 1,
      simulated: false,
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
        position TEXT,
        watching INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        truck TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        declined INTEGER NOT NULL DEFAULT 0
      );
    `);
    // Groups made before browsers could watch have no column for it.
    const columns = this.ctx.storage.sql
      .exec<{ name: string }>("SELECT name FROM pragma_table_info('members')")
      .toArray();
    if (!columns.some(({ name }) => name === 'watching'))
      this.ctx.storage.sql.exec(
        'ALTER TABLE members ADD COLUMN watching INTEGER NOT NULL DEFAULT 0',
      );
  }
}
