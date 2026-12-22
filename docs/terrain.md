# Terrain

Public map data for the event area, bundled so it works with no signal. Rebuild it with [uv](https://docs.astral.sh/uv/), then rebuild the trails:

```bash
uv run scripts/terrain.py
```

```bash
npm run heights
```

```bash
npm run trails
```

The script asks only for the boxes in `aerial-bounds.json`. It never reads or sends trail data.

## What it makes

| File                                     | Holds                                                            | In the app | In git |
| ---------------------------------------- | ---------------------------------------------------------------- | ---------- | ------ |
| `apps/mobile/assets/map/relief.jpg`      | Shaded relief, about 1 m per pixel, placed by the `detail` box   | 1.5 MB     | yes    |
| `apps/mobile/assets/map/aerial-wide.jpg` | Summer photo of the wider area, placed by the `wide` box         | 2.8 MB     | yes    |
| `apps/mobile/src/data/contours.json`     | 10 ft contours; `index` marks every 50 ft                        | 0.2 MB     | yes    |
| `apps/mobile/src/data/streams.json`      | Mapped streams, and channels worked out from the lidar           | 0.1 MB     | yes    |
| `data/elevation.bin`, `.json`            | 2 m elevation grid, for the grades `npm run trails` works out    | no         | yes    |
| `apps/mobile/assets/map/heights.bin`     | The same grid packed for the 3D view, by `npm run heights`       | 0.7 MB     | yes    |
| `data/leafoff-2013.jpg`                  | Spring photo with no leaves on the trees, same box as the relief | not yet    | no     |

## Sources, checked December 2026

| Data                               | Date                                  | Detail                                 | Terms                                                               |
| ---------------------------------- | ------------------------------------- | -------------------------------------- | ------------------------------------------------------------------- |
| USGS lidar, `ME_SouthCentral_B22`  | April 7-21, 2022, before the leaves   | 1 m, heights within about 10 cm RMSE   | No restrictions; credit to USGS appreciated                         |
| USGS lidar, `ME_MidCoast_2021_B21` | May 2021 to May 2022                  | 1 m; only the northeast edge           | The same                                                            |
| USGS 3D Hydrography Program        | Served 2026, lines from the older NHD | Hand-mapped, can be tens of meters off | Public domain                                                       |
| USGS National Map photo (NAIP)     | Summer                                | 0.6 m, bundled at about 2.4 m          | Public domain                                                       |
| Maine GeoLibrary regional photo    | Spring 2013, no leaves                | 0.6 m                                  | "Access: Public. Use: User assumes risk." Nothing on redistribution |

The `wide` box reaches 4.7 km either side of the trails. That is what a small phone held sideways shows when the trails fill its height.

The 2013 photo stays out of git and the app until the Maine GeoLibrary confirms it may be redistributed.

The 2023 photo was taken on November 13, with most leaves down. `uv run scripts/photos.py` builds the photos for 2023, 2018, 2015 and 2011 from Microsoft's public copy of NAIP (public domain). `aerial.jpg` is 2021. Each is one picture at 0.7 to 1 m per pixel, and 2023 also has tiles at its full 0.3 m in `aerial-2023.pmtiles` (16 MB), which the flat map reads up close. The 3D view uses the pictures only. Outside the `detail` box every year shows the same summer photo.

| Photo year | Taken       | Original detail | Bundled detail                  |
| ---------- | ----------- | --------------- | ------------------------------- |
| 2023       | November 13 | 0.3 m           | 0.3 m up close, 0.7 m otherwise |
| 2021       | September 4 | 0.6 m           | 0.7 m                           |
| 2018       | July 19     | 0.6 m           | 0.7 m                           |
| 2015       | July 3      | 1 m             | 1 m                             |
| 2011       | July 28     | 1 m             | 1 m                             |

Credit all of them as "USDA National Agriculture Imagery Program (NAIP)".

Newer state photos (2015-2022) and sharper town photos do not cover this area. Summer photos do, but leaves hide the trails.

## In the app

`heights.bin` keeps all 1500 × 1500 cells, in steps of 10 cm because the survey is no better than that. Each cell is stored as its difference from a guess made from its neighbors, then compressed. Half the detail would save 0.45 MB, but the ground right in front of the truck would lose its shape. See [relief-3d.md](relief-3d.md) for how it is drawn.

## Limits

- The ground was measured in 2022. Anything dug, washed out or built since is missing.
- Lidar shows the shape of the ground, not whether a way is open, legal or on the event map.
- `lidar` channels are where water should collect. They can be dry, and a culvert can throw them off. Show them as likely, not certain.
- Nothing here knows about ice or snow.
- Grades follow the drawn trail line, which can sit a few meters off the real bed. Treat them as rough.

## Hill warnings

Heights are taken every 10 m along a trail and smoothed, and each grade is measured over 30 m. A short, sharp pitch is steeper in real life than the number shown, and nothing says how much a trail leans sideways or whether a truck can make it.

| Level      | Grade       | On the event trails (21 km)      |
| ---------- | ----------- | -------------------------------- |
| No warning | Under 10%   | About 95 of every 100 m          |
| Steep      | 10% to 14%  | About one stretch per kilometer  |
| Very steep | 15% or more | Four stretches, the steepest 17% |

The levels are low because the ground is mostly gentle: half of it is under about 2%. At the usual road-sign level of about 8%, warnings would come too often to mean anything. The driving view warns up to 300 m ahead. Where there is no height data, it says so instead of showing flat ground.
