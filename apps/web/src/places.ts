/** Places on the bundled map, which the server knows only by id. */
import { placeObstacleId } from '@romp/shared';
import { places } from '@/model/trailMap';

export const PLACES = places.features.map(({ properties, geometry }) => ({
  id: properties.id,
  name: properties.name,
  notes: properties.notes,
  unconfirmed: properties.unconfirmed,
  point: geometry.coordinates,
}));

const NAMES = new Map(
  PLACES.map(({ id, name }) => [placeObstacleId(id), name]),
);

export const obstacleTitle = (obstacleId: string, name: string) =>
  NAMES.get(obstacleId) ?? (name || 'Unnamed spot');
