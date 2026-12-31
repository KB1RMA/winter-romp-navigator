# Update the trail map

The official map is private until the organizer approves publishing it, so everything matching `data/romp*` is ignored by git, and the apps do not have it built in: they [download it](map-pack.md) after sign-in. Without the private files, the pack holds a made-up sample.

| File                                               | What it is                                                |
| -------------------------------------------------- | --------------------------------------------------------- |
| `data/romp.gpx`                                    | The current map. Decides where trails run and their names |
| `data/romp-directions.json`                        | Which way each trail on it runs                           |
| `data/romp-traced.geojson`                         | Roads traced from the aerial photo, to correct its lines  |
| `data/romp-2021.geojson`                           | Older map with arrows, difficulty colors and warnings     |
| `data/romp-2022.geojson`, `data/romp-2023.geojson` | Maps in between, for the trail history                    |
| `data/romp-2025.gpx`                               | The map before the current one, for the same              |
| `data/romp-drives.geojson`                         | Recorded drives, used to check the arrows                 |

To update it, edit the map in Gaia, export it over `data/romp.gpx`, then run:

```bash
npm run trails -- --report
```

Words in a track's notes set its details, and always win over the 2021 map:

| In the notes               | Result                                        |
| -------------------------- | --------------------------------------------- |
| `one-way`                  | One-way, in the direction the track was drawn |
| `one-way reverse`          | One-way, against the direction it was drawn   |
| `easy`, `moderate`, `hard` | Difficulty                                    |

`data/romp-directions.json` lists every trail on the current map by its id, with where its line starts and ends. It wins over notes, the 2021 arrows and recorded drives. The `way` of each is one of these:

| `way`         | Result                                                           |
| ------------- | ---------------------------------------------------------------- |
| `drawn`       | One-way, the way the track was drawn, like the arrows Gaia shows |
| `reverse`     | One-way, against the way it was drawn                            |
| `two-way`     | No arrow                                                         |
| `unconfirmed` | "Direction unconfirmed" and no arrow                             |

The build stops if a trail is missing from the list, or its line has changed since: check its direction again, then correct the entry. Gaia puts arrows on every track, so use `drawn` only when the organizer has said that is the way to drive.

For a new year, first add the outgoing map to the list in `scripts/build-trails.mjs` and update `CURRENT_YEAR`. Then start a new directions list, where nothing is settled yet, and go through it with the organizer:

```bash
node scripts/build-trails.mjs --list-directions
```

Without that list, a 2021 arrow that disagrees with a recorded drive shows as "Direction unconfirmed" and is not drawn. With it, the list decides, so nothing flags the disagreement.

Then send it to the phones and the web map, with no app release or deployment: see [the map download](map-pack.md#publishing-a-map).

```bash
npm run map:publish -- production
```

It publishes only once you confirm the number of trails.
