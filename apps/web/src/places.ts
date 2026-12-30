/** Places on the trail map, which the server knows only by id. */
import { placeObstacleId } from '@romp/shared';
import { useMapData } from './mapData';

export const usePlaces = () =>
  useMapData().places.features.map(({ properties, geometry }) => ({
    id: properties.id,
    name: properties.name,
    notes: properties.notes,
    unconfirmed: properties.unconfirmed,
    point: geometry.coordinates,
  }));

export const useObstacleTitle = (obstacleId: string, name: string) =>
  usePlaces().find(({ id }) => placeObstacleId(id) === obstacleId)?.name ??
  (name || 'Unnamed spot');
