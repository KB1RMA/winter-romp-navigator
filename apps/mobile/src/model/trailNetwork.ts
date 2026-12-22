import generated from '@/data/navigation.generated.json';
import type { Network } from './network';
import { arrows } from './trailMap';

/** The bundled trails and how they connect. */
export const trailNetwork = generated as unknown as Network;

/** Trails that run one way for their whole length. */
export const settledTrailIds = trailNetwork.trails
  .filter(({ oneWay }) => oneWay !== null)
  .map(({ id }) => id);

/** Leaves out trails whose arrows disagree, which the driving view calls unconfirmed. */
export const settledArrows: typeof arrows = {
  ...arrows,
  features: arrows.features.filter(({ properties }) =>
    settledTrailIds.includes(properties.trailId),
  ),
};
