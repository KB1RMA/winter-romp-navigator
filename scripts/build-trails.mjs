// Turns the Romp maps into the map pack: data/romp-pack.json, which the phone apps and the
// web map download. It is ignored by git, like the files it comes from. See docs/map-pack.md.
//   data/romp.gpx           the current map; decides where trails run
//   data/romp-directions.json  which way each of its trails runs. See directions.mjs
//   data/romp-removed.json  trails taken off it, which must not come back from 2021. See removed.mjs
//   data/romp-traced.geojson  roads traced from the aerial photo, to correct that map's lines
//   data/romp-2021.geojson  older map with directions, difficulty and warnings
//   data/romp-2022.geojson, romp-2023.geojson  maps in between, for the trail history
//   data/romp-2025.gpx     the map before the current one, for the same
//   data/romp-drives.geojson  recorded drives, used to check those directions
//   data/elevation.*        public terrain from terrain.py, for grades
//   data/romp-license.txt   the terms the map is shared under, if there are any
// Without them, or with ROMP_SAMPLE_MAP set, it uses a made-up sample (for CI and new contributors).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tidyTrails } from './connect.mjs';
import { blankDirections, settleDirections } from './directions.mjs';
import { readElevation } from './elevation.mjs';
import { lastSeen, mapRecord, trailHistory } from './history.mjs';
import { mergeMaps } from './merge.mjs';
import { buildNetwork } from './network.mjs';
import { withoutRemoved } from './removed.mjs';
import { gpxToMap } from './trails.mjs';

/** The Romp that data/romp.gpx was last used for. */
const CURRENT_YEAR = 2027;

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const official = path('../data/romp.gpx');
const useOfficial = !process.env.ROMP_SAMPLE_MAP && existsSync(official);
/**
 * What the published map is made from. Leaving one out still builds a map, but a wrong one: without
 * the drives a disputed trail gets a firm arrow, without the traced roads lines sit up to 20 m off, and
 * without the removed trails those come back.
 */
const SOURCES = [
  'romp.gpx',
  'romp-directions.json',
  'romp-removed.json',
  'romp-traced.geojson',
  'romp-2021.geojson',
  'romp-2022.geojson',
  'romp-2023.geojson',
  'romp-2025.gpx',
  'romp-drives.geojson',
];
const missing = SOURCES.filter((name) => !existsSync(path(`../data/${name}`)));
// Set wherever the map goes out, so neither the made-up sample nor a partial map can be published.
if (process.env.ROMP_MAP_REQUIRED && (!useOfficial || missing.length > 0))
  throw new Error(
    `The real map is needed here. Missing from data/: ${missing.join(', ') || 'nothing, but ROMP_SAMPLE_MAP is set'}`,
  );
// A copy of the made-up map under the real one's name.
const isSample =
  !useOfficial || read(official) === read(path('../data/sample.gpx'));
if (process.env.ROMP_MAP_REQUIRED && isSample)
  throw new Error('data/romp.gpx is the made-up sample, not the real map');
// Without it the app would look for the server on the phone itself.
// Only the app's store builds set this.
if (process.env.ROMP_API_REQUIRED && !process.env.EXPO_PUBLIC_API_URL)
  throw new Error('EXPO_PUBLIC_API_URL is not set for this store build');

const current = gpxToMap(
  read(useOfficial ? official : path('../data/sample.gpx')),
);

// For a new map: every trail, with nothing settled yet.
if (process.argv.includes('--list-directions')) {
  console.log(JSON.stringify(blankDirections(current.trails), null, 2));
  process.exit();
}

const optional = (name) => {
  const file = path(`../data/${name}`);

  return useOfficial && existsSync(file)
    ? JSON.parse(read(file))
    : { features: [] };
};

const previous = path('../data/romp-2025.gpx');
const listed = path('../data/romp-directions.json');
const settled =
  useOfficial && existsSync(listed)
    ? settleDirections(current.trails, JSON.parse(read(listed)))
    : current.trails;
if (useOfficial && !existsSync(listed))
  console.warn(
    'No data/romp-directions.json, so directions come from the 2021 arrows',
  );
const older = optional('romp-2021.geojson');
// The history below compares the maps as drawn, so it keeps the untidied lines.
const { unplacedArrows, ...merged } = mergeMaps(
  {
    ...current,
    trails: tidyTrails(settled, optional('romp-traced.geojson')),
  },
  older,
  optional('romp-drives.geojson'),
);
const removed = path('../data/romp-removed.json');
const map = withoutRemoved(
  merged,
  useOfficial && existsSync(removed) ? JSON.parse(read(removed)) : [],
);
const maps = [
  { year: 2021, trails: older.features },
  { year: 2022, trails: optional('romp-2022.geojson').features },
  { year: 2023, trails: optional('romp-2023.geojson').features },
  {
    year: 2025,
    trails:
      useOfficial && existsSync(previous)
        ? gpxToMap(read(previous)).trails.features
        : [],
  },
  { year: CURRENT_YEAR, trails: current.trails.features },
]
  .map(({ year, trails }) => ({
    year,
    trails: trails.filter(({ geometry }) => geometry.type === 'LineString'),
  }))
  .filter(({ trails }) => trails.length > 0);
const history = trailHistory(maps);
// Compared as drawn, like the history: tidying can move a line off its own year's map.
const drawn = new Map(
  current.trails.features.map((trail) => [trail.id, trail]),
);
const trailsWithHistory = {
  ...map.trails,
  features: map.trails.features.map((trail) => ({
    ...trail,
    properties: {
      ...trail.properties,
      ...mapRecord(drawn.get(trail.id) ?? trail, maps, history),
      ...(trail.properties.unconfirmed
        ? { lastSeen: lastSeen(trail, maps) }
        : {}),
    },
  })),
};

const network = buildNetwork(
  map,
  readElevation(path('../data/elevation.json'), path('../data/elevation.bin')),
);
const license = path('../data/romp-license.txt');
writeFileSync(
  path('../data/romp-pack.json'),
  JSON.stringify({
    format: 1,
    ...(isSample ? { sample: true } : {}),
    builtAt: Date.now(),
    license:
      useOfficial && existsSync(license) ? read(license).trim() || null : null,
    ...map,
    trails: trailsWithHistory,
    history,
    network,
  }),
);

const trails = map.trails.features.map(({ properties }) => properties);
const count = (test) => trails.filter(test).length;
console.log(
  `${useOfficial ? 'Romp map' : 'Sample map'}: ${trails.length} trails, ` +
    `${count(({ direction }) => direction === 'one-way')} one-way, ` +
    `${count(({ direction }) => direction === 'disputed')} with disputed direction, ` +
    `${count(({ unconfirmed }) => unconfirmed)} only on the older map, ` +
    `${map.arrows.features.length} arrows (${unplacedArrows.length} not on any trail), ` +
    `${network.junctions.length} junctions`,
);

if (process.argv.includes('--report')) {
  console.table(
    trails.map(({ name, difficulty, direction, frozenOnly, unconfirmed }) => ({
      name,
      difficulty,
      direction,
      frozenOnly,
      unconfirmed,
    })),
  );
  history.forEach(({ year, trails: { features } }) => {
    console.log(year);
    console.table(
      features
        .map(({ properties: { name, change, was } }) => ({ name, change, was }))
        .filter(({ change }) => change !== 'same'),
    );
  });
  console.log('Arrows not on any trail:', unplacedArrows);
}
