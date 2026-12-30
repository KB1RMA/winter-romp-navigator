import { z } from 'zod';

/** A change that older apps cannot read gets a new number, and a new file beside the old one. */
export const MAP_FORMAT = 1;
/** What the pack is called in its bucket. */
export const MAP_KEY = `map-v${String(MAP_FORMAT)}.json`;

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

/** The drone picture of the clearing, and what stands in it. The web map asks for these and nothing else beside them. */
export const CLOSE_UP_FILES = {
  'clearing.json': 'application/json',
  'clearing.bin': 'application/octet-stream',
  'clearing.webp': 'image/webp',
  'clearing-objects.webp': 'image/webp',
} as const;
export type CloseUpFile = keyof typeof CLOSE_UP_FILES;

export const isCloseUpFile = (name: string): name is CloseUpFile =>
  Object.hasOwn(CLOSE_UP_FILES, name);

/** What a file is called in the trail map's bucket. */
export const closeUpKey = (name: string) => `close-up/${name}`;

export const CloseUpAbout = z.object({
  /** The day it was taken, as YYYY-MM-DD. */
  taken: z.iso.date(),
  /** Northwest, northeast, southeast, southwest. */
  corners: z.tuple([lngLat, lngLat, lngLat, lngLat]),
  /** What the shapes are measured from. */
  origin: lngLat,
  vertices: z.number().int().positive().max(65_536),
  indices: z.number().int().positive(),
});
export type CloseUpAbout = z.output<typeof CloseUpAbout>;

/** East, south, ground height, height above ground, and the two places in the colors. */
export const CLOSE_UP_NUMBERS = 6;

/** How long the shapes are: every vertex as 4-byte numbers, then the 2-byte indices. */
export const closeUpBytes = ({ vertices, indices }: CloseUpAbout) =>
  vertices * CLOSE_UP_NUMBERS * 4 + indices * 2;
