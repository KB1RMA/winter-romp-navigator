/**
 * Named places on the map, such as a steep climb. Each has conditions and photos of its own,
 * apart from the trails that pass it.
 */
import { placeObstacleId } from '@romp/shared';
import { visitsTo } from './alongTrail.ts';
import type { LngLat } from './geo.ts';
import type { NetworkTrail } from './network.ts';
import type { Obstacle } from './obstacles.ts';

/** A place on the bundled map. */
export type Place = {
  id: string;
  name: string;
  notes: string;
  /** Only on the older map, so it may be gone. */
  unconfirmed: boolean;
  point: LngLat;
};

/** A place and what people said about it. Its `id` is the one its reports go by. */
export type PointOfInterest = Obstacle & {
  placeId: string;
  notes: string;
  unconfirmed: boolean;
};

/** How far from a trail's line something on it can be. */
export const ON_TRAIL_M = 30;

/** Every place, by name, including those nobody has reported on. */
export const buildPointsOfInterest = (
  places: Place[],
  obstacles: Obstacle[],
): PointOfInterest[] =>
  places
    .map(({ id, ...place }) => {
      const obstacleId = placeObstacleId(id);

      return {
        ...place,
        id: obstacleId,
        placeId: id,
        onMap: true,
        reports:
          obstacles.find((obstacle) => obstacle.id === obstacleId)?.reports ??
          [],
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

/** Those a trail passes, in the order its line reaches them. */
export const alongTrail = <T extends { point: LngLat }>(
  trail: Pick<NetworkTrail, 'line'>,
  items: T[],
): T[] =>
  items
    .flatMap((item) =>
      visitsTo(trail, item.point, ON_TRAIL_M)
        .slice(0, 1)
        .map(({ at }) => ({ item, at })),
    )
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
