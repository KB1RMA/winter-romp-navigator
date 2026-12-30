// Turns the Romp maps into the map pack: data/romp-pack.json, which the phone apps and the
// web map download. It is ignored by git, like the files it comes from. See docs/map-pack.md.
//   data/romp.gpx           the current map; decides where trails run
//   data/romp-traced.geojson  roads traced from the aerial photo, to correct that map's lines
//   data/romp-2021.geojson  older map with directions, difficulty and warnings
//   data/romp-2022.geojson, romp-2023.geojson  maps in between, for the trail history
//   data/romp-drives.geojson  recorded drives, used to check those directions
//   data/elevation.*        public terrain from terrain.py, for grades
//   data/romp-license.txt   the terms the map is shared under, if there are any
// Without them, or with ROMP_SAMPLE_MAP set, it uses a made-up sample (for CI and new contributors).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tidyTrails } from './connect.mjs';
import { readElevation } from './elevation.mjs';
import { lastSeen, mapRecord, trailHistory } from './history.mjs';
import { mergeMaps } from './merge.mjs';
import { buildNetwork } from './network.mjs';
import { gpxToMap } from './trails.mjs';

/** The Romp that data/romp.gpx was last used for. */
const CURRENT_YEAR = 2025;

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const read = (file) => readFileSync(file, 'utf8');
const official = path('../data/romp.gpx');
const useOfficial = !process.env.ROMP_SAMPLE_MAP && existsSync(official);
// Set wherever the map goes out, so the made-up sample can never be published.
if (process.env.ROMP_MAP_REQUIRED && !useOfficial)
  throw new Error('data/romp.gpx is missing, and the real map is needed here');
// Without it every line still looks right, but some sit up to 20 m from the road in the photo.
if (
  process.env.ROMP_MAP_REQUIRED &&
  !existsSync(path('../data/romp-traced.geojson'))
)
  throw new Error(
    'data/romp-traced.geojson is missing, and the map needs its corrections',
  );
// Without it the app would look for the server on the phone itself.
// Only the app's store builds set this: the web app needs the map, but no address.
if (process.env.ROMP_API_REQUIRED && !process.env.EXPO_PUBLIC_API_URL)
  throw new Error('EXPO_PUBLIC_API_URL is not set for this store build');

const current = gpxToMap(
  read(useOfficial ? official : path('../data/sample.gpx')),
);

const optional = (name) => {
  const file = path(`../data/${name}`);

  return useOfficial && existsSync(file)
    ? JSON.parse(read(file))
    : { features: [] };
};

const older = optional('romp-2021.geojson');
// The history below compares the maps as drawn, so it keeps the untidied lines.
const { unplacedArrows, ...map } = mergeMaps(
  {
    ...current,
    trails: tidyTrails(current.trails, optional('romp-traced.geojson')),
  },
  older,
  optional('romp-drives.geojson'),
);
const maps = [
  { year: 2021, trails: older.features },
  { year: 2022, trails: optional('romp-2022.geojson').features },
  { year: 2023, trails: optional('romp-2023.geojson').features },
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
