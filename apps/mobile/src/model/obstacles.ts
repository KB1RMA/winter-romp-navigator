/** Places on the trails that people report on, and what they say about them. */
import {
  placeObstacleId,
  type Report,
  type ReportedObstacle,
  SAME_OBSTACLE_METERS,
} from '@romp/shared';
import { trailsAt, visitsTo } from './alongTrail.ts';
import { distanceMeters, type LngLat } from './geo.ts';
import type { Network } from './network.ts';
import { blockedIds, type ReportState } from './reports.ts';
import type { Whereabouts } from './trailMatch.ts';

export type ObstacleReport = Report & {
  mine: boolean;
  /** Not sent yet, so nobody else can see it. */
  waiting: boolean;
  /** Its photo still has to be sent. */
  photoWaiting: boolean;
  problem: string | null;
  /** When this person said it was still like this. */
  confirmedByMe: number | null;
};

export type Obstacle = {
  id: string;
  /** Empty for an added one that nobody has named. */
  name: string;
  point: LngLat;
  /** On the bundled map, rather than added by someone. */
  onMap: boolean;
  /** A place only on the older map, so it may be gone. */
  unconfirmed?: boolean;
  /** Newest first. */
  reports: ObstacleReport[];
};

type Place = {
  id: string;
  name: string;
  point: LngLat;
  unconfirmed?: boolean;
};

/** Places to park, eat or sleep are on the map too, and nobody has to drive over those. */
const NOT_OBSTACLES =
  /\b(parking|lunch|food|cabin|camp|camping|staging|house|outhouse|restrooms?|toilets?)\b/i;

/** How far a trail can be from an obstacle on it. */
const ON_TRAIL_M = 30;

/** The obstacle a report was made about, as this device knew it. */
export const reportedId = (obstacle: ReportedObstacle) =>
  'placeId' in obstacle ? placeObstacleId(obstacle.placeId) : obstacle.id;

const allReports = (state: ReportState): ObstacleReport[] => {
  const { feed, own, confirmed, flagged } = state;
  const blocked = blockedIds(state);
  const mine = new Map(own.map((report) => [report.id, report]));
  const confirmations = new Map(
    confirmed.map((reaction) => [reaction.reportId, reaction]),
  );
  const hidden = new Set(flagged.map(({ reportId }) => reportId));
  const listed = (feed?.reports ?? []).map((report): ObstacleReport => {
    const ours = mine.get(report.id);
    const confirmation = confirmations.get(report.id);

    return {
      ...report,
      // Whoever flags a report stops seeing its words and photo at once.
      ...(hidden.has(report.id)
        ? { note: '', photo: false, flagged: true }
        : {}),
      ...(ours ? { note: ours.report.note } : {}),
      photo:
        !hidden.has(report.id) && (ours ? ours.photo !== 'none' : report.photo),
      confirmations:
        report.confirmations + (confirmation && !confirmation.sent ? 1 : 0),
      confirmedAt: confirmation
        ? Math.max(report.confirmedAt ?? 0, confirmation.at)
        : report.confirmedAt,
      mine: ours !== undefined,
      waiting: ours !== undefined && !ours.sent,
      photoWaiting: ours?.photo === 'waiting',
      problem: ours?.problem ?? null,
      confirmedByMe: confirmation?.at ?? null,
    };
  });
  const known = new Set(listed.map(({ id }) => id));
  const unlisted = own
    .filter(({ id }) => !known.has(id))
    .map(
      ({ id, report, sent, photo, obstacleId, problem }): ObstacleReport => ({
        id,
        obstacleId: obstacleId ?? reportedId(report.obstacle),
        condition: report.condition,
        note: report.note,
        photo: photo !== 'none',
        at: report.at,
        confirmations: 0,
        confirmedAt: null,
        flagged: false,
        mine: true,
        waiting: !sent,
        photoWaiting: photo === 'waiting',
        problem,
        confirmedByMe: null,
      }),
    );

  return [...unlisted, ...listed]
    .filter(({ id }) => !mine.get(id)?.deleting && !blocked.has(id))
    .sort((a, b) => b.at - a.at);
};

/** Every obstacle this device knows: on the map, added by others, and added here. */
export const buildObstacles = (
  places: Place[],
  state: ReportState,
): Obstacle[] => {
  const reports = allReports(state);
  const reportsFor = (id: string) =>
    reports.filter(({ obstacleId }) => obstacleId === id);
  const onMap = places
    .map(({ id, name, point, unconfirmed = false }) => ({
      id: placeObstacleId(id),
      name,
      point,
      unconfirmed,
      onMap: true,
    }))
    .map((obstacle) => ({ ...obstacle, reports: reportsFor(obstacle.id) }))
    .filter(
      (obstacle) =>
        obstacle.reports.length > 0 || !NOT_OBSTACLES.test(obstacle.name),
    );
  const ownNames = state.own.flatMap(({ report, obstacleId }) =>
    'placeId' in report.obstacle
      ? []
      : [{ ...report.obstacle, id: obstacleId ?? report.obstacle.id }],
  );
  const added = [
    ...new Map(
      [...ownNames, ...(state.feed?.obstacles ?? [])].map((obstacle) => [
        obstacle.id,
        obstacle,
      ]),
    ).values(),
  ].map(({ id, name, lat, lon }): Obstacle => ({
    id,
    // A name typed here shows before it has been sent.
    name: name || (ownNames.find((own) => own.id === id)?.name ?? ''),
    point: [lon, lat],
    onMap: false,
    reports: reportsFor(id),
  }));

  return [...onMap, ...added.filter((obstacle) => obstacle.reports.length > 0)];
};

/** An obstacle by its id, or by the one it had here before the server knew it. */
export const findObstacle = (
  obstacles: Obstacle[],
  { own }: Pick<ReportState, 'own'>,
  id: string,
) =>
  obstacles.find((obstacle) => obstacle.id === id) ??
  obstacles.find(
    (obstacle) =>
      obstacle.id ===
      own.find(({ report }) => reportedId(report.obstacle) === id)?.obstacleId,
  ) ??
  null;

export const toReported = ({
  id,
  name,
  point: [lon, lat],
  onMap,
}: Obstacle): ReportedObstacle =>
  onMap ? { placeId: id.replace(/^place:/, '') } : { id, name, lat, lon };

/** What to call an obstacle. One without a name goes by its trail, which only the app knows. */
export const obstacleName = (
  network: Pick<Network, 'trails'>,
  { name, point }: Pick<Obstacle, 'name' | 'point'>,
) => {
  if (name) return name;
  const [trail] = trailsAt(network, point, ON_TRAIL_M);

  return trail ? `Spot on ${trail.name}` : 'Unnamed spot';
};

export const MAY_BE_GONE = 'Only on an older map. It may not be there.';

/** What the map says about the trails here. A report never replaces or softens these. */
export const mapWarnings = (
  network: Pick<Network, 'trails'>,
  point: LngLat,
): string[] => {
  const trails = trailsAt(network, point, ON_TRAIL_M);
  const about = (
    text: string,
    applies: (trail: Network['trails'][number]) => boolean,
  ) => trails.filter(applies).map(({ name }) => `${name}: ${text}`);

  return [
    ...new Set([
      ...about('cross only when frozen', ({ frozenOnly }) => frozenOnly),
      ...about(
        'one-way',
        ({ direction, oneWay }) => direction === 'one-way' && oneWay !== null,
      ),
      ...about(
        'one-way in places, or direction unconfirmed',
        ({ direction, oneWay }) =>
          direction === 'mixed' ||
          direction === 'disputed' ||
          (direction === 'one-way' && oneWay === null),
      ),
      ...about('may not be open', ({ unconfirmed }) => unconfirmed),
    ]),
  ];
};

/** Close enough that someone reporting here most likely means it. */
const LIKELY_M = 60;
const NEARBY_M = 250;
const CHOICES = 3;

/**
 * What a report made here could be about, nearest first, so that nobody adds a place that
 * is already there. `likely` is the one to assume, and `canAdd` is false right next to one.
 */
export const suggestObstacles = (obstacles: Obstacle[], point: LngLat) => {
  const near = obstacles
    .map((obstacle) => ({
      obstacle,
      distance: distanceMeters(point, obstacle.point),
    }))
    .filter(({ distance }) => distance <= NEARBY_M)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, CHOICES);
  const [nearest] = near;

  return {
    near,
    likely: nearest && nearest.distance <= LIKELY_M ? nearest.obstacle : null,
    canAdd: !nearest || nearest.distance > SAME_OBSTACLE_METERS,
  };
};

const LOOK_AHEAD_M = 800;
/** Within this distance the truck is at the obstacle, not before or past it. */
const HERE_M = 15;

/**
 * The next obstacle someone has reported on along the current trail. Null unless it is known
 * which trail this is and which way the truck is driving it.
 */
export const obstacleAhead = (
  { trails }: Pick<Network, 'trails'>,
  where: Whereabouts,
  obstacles: Obstacle[],
): { obstacle: Obstacle; report: ObstacleReport; distance: number } | null => {
  if (where.status !== 'on' || where.way === null) return null;
  const { trailId, at, way } = where;
  const trail = trails.find(({ id }) => id === trailId);
  if (!trail) return null;
  const [next] = obstacles
    .flatMap((obstacle) => {
      const [report] = obstacle.reports;

      return report
        ? visitsTo(trail, obstacle.point, ON_TRAIL_M).map((visit) => ({
            obstacle,
            report,
            distance: way === 'forward' ? visit.at - at : at - visit.at,
          }))
        : [];
    })
    .filter(({ distance }) => distance >= -HERE_M && distance <= LOOK_AHEAD_M)
    .sort((a, b) => a.distance - b.distance);

  return (
    (next && {
      ...next,
      distance: next.distance <= HERE_M ? 0 : next.distance,
    }) ??
    null
  );
};
