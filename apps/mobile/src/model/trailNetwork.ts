import generated from '@/data/navigation.generated.json';
import type { Network } from './network';

/** The bundled trails and how they connect. */
export const trailNetwork = generated as unknown as Network;
