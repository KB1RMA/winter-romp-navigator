import type { MapPack } from '@romp/shared';
import type { Network } from './network';
import { arrowsOfSettled, markDirections } from './reliefScene.ts';
import type { YearMap } from './trailHistory';
import type { Arrows, Places, Trails } from './trailMap';

export type Bounds = [number, number, number, number];

/** The downloaded map, with what every screen works out from it. */
export type MapData = {
  /** When it was made. Null while this phone has no map. */
  builtAt: number | null;
  license: string | null;
  trails: Trails;
  places: Places;
  /** Every year's map we have, oldest first. */
  history: YearMap[];
  /** The trails and how they connect. */
  network: Network;
  /** Each trail with how to mark its direction. */
  markedTrails: ReturnType<typeof markDirections>;
  /** Every one-way marker, settled or not. */
  arrows: Arrows;
  /** The arrows every map draws: trails that run one way for their whole length. */
  settledArrows: Arrows;
  trailBounds: Bounds;
};

const boundsOfTrails = (trails: Trails, fallback: Bounds): Bounds => {
  const points = trails.features
    .filter(({ properties }) => !properties.unconfirmed)
    .flatMap(({ geometry }) => geometry.coordinates);
  if (points.length === 0) return fallback;
  const lons = points.map(([lon]) => lon);
  const lats = points.map(([, lat]) => lat);

  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ];
};

const none = { type: 'FeatureCollection' as const, features: [] };

/** `fallback` is where to look while there are no trails. */
export const toMapData = (pack: MapPack | null, fallback: Bounds): MapData => {
  // The schema checks what matters for safety; the rest is as the build script wrote it.
  const trails = (pack?.trails ?? none) as unknown as Trails;
  const network = (pack?.network ?? {
    trails: [],
    junctions: [],
    profileStep: 10,
  }) as unknown as Network;
  const arrows = (pack?.arrows ?? none) as unknown as Arrows;

  return {
    builtAt: pack?.builtAt ?? null,
    license: pack?.license ?? null,
    trails,
    places: (pack?.places ?? none) as unknown as Places,
    history: (pack?.history ?? []) as unknown as YearMap[],
    network,
    arrows,
    markedTrails: markDirections(trails, network.trails),
    settledArrows: arrowsOfSettled(arrows, network.trails),
    trailBounds: boundsOfTrails(trails, fallback),
  };
};
