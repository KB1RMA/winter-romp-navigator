import type { MapPack } from '@romp/shared';
import pack from '../../../data/romp-pack.json';
import { toMapData } from '@/model/mapData';
import { photoBounds } from '@/model/trailMap';

export const mapPack = pack as unknown as MapPack;
/** The web map is private, behind Access, so it is built in rather than downloaded. */
export const mapData = toMapData(mapPack, photoBounds);
