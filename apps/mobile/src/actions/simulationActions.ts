import { simulatedRoutes } from '@/model/simulatedRoutes';
import { api } from '@/services/api';
import { getState } from '@/storage/appState';
import { getMapData } from '@/storage/mapStore';

export const simulationActions = {
  /** Everyone using the same server sees it. */
  start: async (
    key: string,
    {
      groups,
      minutes,
      withMembers,
    }: { groups: number; minutes: number; withMembers: boolean },
  ) => {
    const { trails, arrows } = getMapData();
    const routes = simulatedRoutes(trails.features, arrows.features);
    if (routes.length === 0)
      throw new Error('No trail on this map has a settled direction to drive.');

    return api.startSimulation(key, {
      groups,
      minutes,
      routes,
      groupCode: withMembers ? (getState().session?.code ?? null) : null,
    });
  },
  stop: api.stopSimulation,
};
