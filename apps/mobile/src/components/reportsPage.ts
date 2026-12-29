import type { Href } from 'expo-router';
import type { Obstacle } from '@/model/obstacles';

/** A point of interest has a page of its own, and a spot someone added has its reports. */
export const reportsPage = ({
  id,
  onMap,
}: Pick<Obstacle, 'id' | 'onMap'>): Href =>
  onMap
    ? { pathname: '/poi/[id]', params: { id: id.replace(/^place:/, '') } }
    : { pathname: '/obstacle/[id]', params: { id } };
