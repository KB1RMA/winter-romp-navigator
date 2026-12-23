import generated from '@/data/navigation.generated.json';
import type { Network } from './network';
import { arrowsOfSettled } from './reliefScene';
import { arrows } from './trailMap';

/** The bundled trails and how they connect. */
export const trailNetwork = generated as unknown as Network;

/** The arrows every map draws: trails that run one way for their whole length. */
export const settledArrows = arrowsOfSettled(arrows, trailNetwork.trails);
