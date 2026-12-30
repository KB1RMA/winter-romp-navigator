/** Places on the trail map, which the server knows only by id. */
import { placeObstacleId } from '@romp/shared';
import { use } from 'react';
import { loadMapIfAny, useMapData } from './mapData';

export const usePlaces = () =>
  useMapData().places.features.map(({ properties, geometry }) => ({
    id: properties.id,
    name: properties.name,
    notes: properties.notes,
    unconfirmed: properties.unconfirmed,
    point: geometry.coordinates,
  }));

/** The map's name for an obstacle, if it is a place on it. Never fails for want of the map. */
export const usePlaceName = (obstacleId: string) =>
  use(loadMapIfAny())?.places.features.find(
    ({ properties }) => placeObstacleId(properties.id) === obstacleId,
  )?.properties.name;
