import { z } from 'zod';

/** A change that older apps cannot read gets a new number, and a new file beside the old one. */
export const MAP_FORMAT = 1;
/** What the latest pack is called in its bucket. */
export const MAP_KEY = `map-v${String(MAP_FORMAT)}.json`;
/** Each revision is also kept under a name of its own, so that people can go back to it. */
export const mapRevisionKey = (id: number) =>
  `map-v${String(MAP_FORMAT)}-${String(id)}.json`;
/** Which revisions there are. */
export const MAP_LIST_KEY = `map-v${String(MAP_FORMAT)}-list.json`;

const lngLat = z.tuple([z.number(), z.number()]);
const line = z.looseObject({
  type: z.literal('LineString'),
  coordinates: z.array(lngLat).min(2),
});
const point = z.looseObject({ type: z.literal('Point'), coordinates: lngLat });
const direction = z.enum(['one-way', 'mixed', 'disputed', 'unmarked']);
const collection = <T extends z.ZodType>(feature: T) =>
  z.looseObject({
    type: z.literal('FeatureCollection'),
    features: z.array(feature),
  });

/**
 * The trail map as the app downloads it. What could point someone the wrong way is checked here,
 * and anything else passes through as built.
 */
export const MapPack = z.looseObject({
  format: z.literal(MAP_FORMAT),
  /** When it was made, in epoch milliseconds. */
  builtAt: z.number().int().positive(),
  /** Terms of the map itself, which the code's license does not cover. */
  license: z.string().nullable(),
  /** What people see it as. Missing from the first maps. */
  name: z.string().min(1).optional(),
  /** Made up, for screenshots and development. Never to be driven by. */
  sample: z.boolean().optional(),
  trails: collection(
    z.looseObject({
      geometry: line,
      properties: z.looseObject({
        id: z.string(),
        name: z.string(),
        direction,
        unconfirmed: z.boolean(),
        mapYears: z.array(z.number()),
      }),
    }),
  ),
  places: collection(
    z.looseObject({
      geometry: point,
      properties: z.looseObject({ id: z.string(), name: z.string() }),
    }),
  ),
  arrows: collection(
    z.looseObject({
      geometry: point,
      properties: z.looseObject({ trailId: z.string(), bearing: z.number() }),
    }),
  ),
  history: z.array(
    z.looseObject({ year: z.number(), trails: collection(z.looseObject({})) }),
  ),
  network: z.looseObject({
    profileStep: z.number().positive(),
    trails: z.array(
      z.looseObject({
        id: z.string(),
        direction,
        oneWay: z.enum(['forward', 'backward']).nullable(),
        unconfirmed: z.boolean(),
        line: z.array(lngLat).min(2),
      }),
    ),
    junctions: z.array(z.looseObject({ id: z.string() })),
  }),
});
export type MapPack = z.output<typeof MapPack>;

/** A map as it was published. It never changes: a correction is a new revision. */
export const MapRevision = z.object({
  /** When it was made, in epoch milliseconds, which no two share. A later one is newer. */
  id: z.number().int().positive(),
  name: z.string().min(1),
});
export type MapRevision = z.output<typeof MapRevision>;

export const mapRevisionOf = ({
  builtAt,
  name,
  history,
  sample,
}: Pick<MapPack, 'builtAt' | 'name' | 'history' | 'sample'>): MapRevision => ({
  id: builtAt,
  name:
    name ??
    (sample ? 'Sample map' : null) ??
    (history.length > 0
      ? `${String(Math.max(...history.map(({ year }) => year)))} map`
      : 'Trail map'),
});

/** The maps that can be downloaded. */
export const MapList = z.object({
  latest: z.number().int().nullable(),
  /** Newest first. */
  revisions: z.array(MapRevision),
});
export type MapList = z.output<typeof MapList>;

export const NO_MAPS: MapList = { latest: null, revisions: [] };

export const withRevision = (
  { latest, revisions }: MapList,
  revision: MapRevision,
  isLatest: boolean,
): MapList => ({
  latest: isLatest ? revision.id : latest,
  revisions: [
    ...revisions.filter(({ id }) => id !== revision.id),
    revision,
  ].sort((a, b) => b.id - a.id),
});

export const withoutRevision = (list: MapList, id: number): MapList => ({
  ...list,
  revisions: list.revisions.filter((revision) => revision.id !== id),
});

/** What the drone close-up is called in the trail map's bucket. One file, so replacing or deleting it is one step. */
export const CLOSE_UP_KEY = 'close-up.json';

/** A drone picture of the clearing, and what stands in it. Files are in base64. */
export const CloseUpPack = z.object({
  /** The day it was taken, as YYYY-MM-DD. */
  taken: z.iso.date(),
  /** Northwest, northeast, southeast, southwest. */
  corners: z.tuple([lngLat, lngLat, lngLat, lngLat]),
  /** What the shapes are measured from. */
  origin: lngLat,
  vertices: z.number().int().positive().max(65_536),
  indices: z.number().int().positive(),
  /** The ground from above, as WebP. */
  picture: z.string().min(1),
  /** The vertices, then the indices. */
  shapes: z.string().min(1),
  /** What the shapes are colored with, as WebP. */
  colors: z.string().min(1),
});
export type CloseUpPack = z.output<typeof CloseUpPack>;

/** East, south, ground height, height above ground, and the two places in the colors. */
export const CLOSE_UP_NUMBERS = 6;

/** How long the shapes are: every vertex as 4-byte numbers, then the 2-byte indices. */
export const closeUpBytes = ({
  vertices,
  indices,
}: Pick<CloseUpPack, 'vertices' | 'indices'>) =>
  vertices * CLOSE_UP_NUMBERS * 4 + indices * 2;
