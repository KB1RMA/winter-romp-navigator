import { XMLParser } from 'fast-xml-parser';

const asArray = (value) => (value === undefined ? [] : [value].flat());
const text = (value) =>
  value === undefined || value === null ? '' : String(value).trim();
const lngLat = (point) => [Number(point['@lon']), Number(point['@lat'])];

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'trail';

/** Reads annotations people can type into a track's notes in Gaia, onX or CalTopo. */
export const parseNotes = (notes) => ({
  oneWay: /\bone[\s-]?way\b/i.test(notes),
  reversed: /\bone[\s-]?way[\s-]+reversed?\b/i.test(notes),
  difficulty:
    notes.match(/\b(easy|moderate|hard)\b/i)?.[1].toLowerCase() ?? null,
});

/** Gaia leaves its own text on tracks: a table of statistics, and a note copied from a pin that is nowhere near. */
export const cleanNotes = (notes) =>
  notes
    .replace(/<table>[\s\S]*?<\/table>/gi, ' ')
    .replace(/\bOuthouse location\./gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const dedupe = (items, keyOf, merge) => [
  ...items
    .reduce((seen, item) => {
      const key = keyOf(item);

      return seen.set(key, seen.has(key) ? merge(seen.get(key), item) : item);
    }, new Map())
    .values(),
];

const joinUnique = (a, b, separator) =>
  [...new Set([a, b].filter(Boolean))].join(separator);

const withUniqueIds = (items) => {
  const { result } = items.reduce(
    ({ counts, result }, item) => {
      const base = slug(item.name);
      const count = (counts[base] ?? 0) + 1;

      return {
        counts: { ...counts, [base]: count },
        result: [
          ...result,
          { ...item, id: count === 1 ? base : `${base}-${count}` },
        ],
      };
    },
    { counts: {}, result: [] },
  );

  return result;
};

const collection = (features) => ({ type: 'FeatureCollection', features });

/**
 * @param {string} gpx
 * @returns {{
 *   trails: import('geojson').FeatureCollection<import('geojson').LineString, { id: string, name: string, notes: string, oneWay: boolean, difficulty: string | null, color: string }>,
 *   places: import('geojson').FeatureCollection<import('geojson').Point, { id: string, name: string, notes: string }>,
 * }}
 */
export const gpxToMap = (gpx) => {
  const parsed = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@',
  }).parse(gpx).gpx;

  const segments = asArray(parsed.trk).flatMap((track) =>
    asArray(track.trkseg).map((segment) => ({
      name: text(track.name) || 'Unnamed trail',
      notes: cleanNotes(joinUnique(text(track.desc), text(track.cmt), ' ')),
      color: text(track.extensions?.line?.color),
      coordinates: asArray(segment.trkpt).map(lngLat),
    })),
  );

  const trails = withUniqueIds(
    dedupe(
      segments.filter(({ coordinates }) => coordinates.length > 1),
      ({ coordinates }) => JSON.stringify(coordinates),
      (a, b) => ({
        ...a,
        name: joinUnique(a.name, b.name, ' / '),
        notes: joinUnique(a.notes, b.notes, ' '),
      }),
    ),
  );

  const places = withUniqueIds(
    dedupe(
      asArray(parsed.wpt).map((point) => ({
        name: text(point.name) || 'Unnamed place',
        notes: text(point.desc),
        coordinates: lngLat(point),
      })),
      ({ name, coordinates }) => JSON.stringify([name, coordinates]),
      (a, b) => ({ ...a, notes: joinUnique(a.notes, b.notes, ' ') }),
    ),
  );

  return {
    trails: collection(
      trails.map(({ id, name, notes, color, coordinates }) => {
        const { oneWay, reversed, difficulty } = parseNotes(notes);

        return {
          type: 'Feature',
          id,
          properties: {
            id,
            name,
            notes,
            oneWay,
            difficulty,
            color: /^[0-9a-f]{6}$/i.test(color) ? `#${color}` : '#FF9D00',
          },
          // One-way arrows follow the order of the points.
          geometry: {
            type: 'LineString',
            coordinates: reversed ? coordinates.toReversed() : coordinates,
          },
        };
      }),
    ),
    places: collection(
      places.map(({ id, name, notes, coordinates }) => ({
        type: 'Feature',
        id,
        properties: { id, name, notes },
        geometry: { type: 'Point', coordinates },
      })),
    ),
  };
};
