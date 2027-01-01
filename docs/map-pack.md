# The map download

There is one published trail map. The iPhone app, the Android app and the [web map](web.md) all download it, and none has a copy built in.

The official trail map is not built into the iPhone or Android app. Once someone is let in, the app asks them to download it from our server. It keeps it on the phone, and checks for a newer one when it is opened. A new map therefore needs no app release.

## What is in it, and what is not

| Downloaded (private)                                  | Built into the app (public data)                 |
| ----------------------------------------------------- | ------------------------------------------------ |
| Trail lines, names, notes, difficulty, one-way arrows | Aerial photos and shaded relief (USDA, USGS)     |
| Places                                                | Contours, streams and ground heights (USGS)      |
| Junctions, grades and the trails' yearly history      | Label fonts and the box the photos are placed by |

The downloaded file, the **map pack**, is about 350 KB of JSON. It holds everything made from `data/romp*`. The photos and terrain are public domain, weigh about 35 MB and do not change with the trails, so they stay in the app.

## Licensing

Separating the map is not the only way to license it differently: one repository or app can hold files under different terms. It is the cleanest way, because the store apps and the public source then contain no map at all, and whoever downloads it can be asked to sign in first.

- The repository's code license does not cover the map pack. Its terms travel inside it: put them in `data/romp-license.txt` (git ignores it) and the app shows them under Map settings.
- **The map is never public.** The organizers allow it to be distributed only to registered event attendees, and app store reviewers may also get it. It goes only to the private bucket, never into this repository, a build, a screenshot or a video.
- This is not legal advice.

## Who can download it

The server asks for what groups and news already ask for: a signed-in account that has been [let in](accounts.md#who-is-let-in). Without the map, a phone that is let in shows photos and terrain, and says plainly that the trail map is not there.

## How it works

1. `npm run trails` writes `data/romp-pack.json` (git ignores it). Without the private files it holds the made-up sample.
2. `npm run map:publish` checks it and uploads it to a private R2 bucket.
3. `GET /v1/map` serves the latest one to attendees, `GET /v1/maps` lists the revisions there are and `GET /v1/maps/<id>` serves one of them. The app sends the version it has and usually gets `304 Not Modified`.
4. The app writes it to a temporary file and then moves it into place, so a lost signal never leaves half a map.

The app keeps the pack in its own documents folder, which other apps cannot read on iOS or Android. It is not in the cache folder, which the system may empty when space runs short. Phone backups may include it.

A download that fails, or that this version of the app cannot read, leaves the map on the phone as it was. So does signing out. A new map applies at once, including in the driving view, which then starts matching again.

### Revisions

Every map published is a revision. It never changes: a correction is a new one, so there can be several for one year. Its id is when it was made, and people see it as its name and that date.

The bucket holds each revision under its id, a list of them, and a copy of the latest as `map-v1.json`, which older apps and the web map read. The app always downloads the latest and shows it, unless someone picks another. Map settings > Choose and manage maps (`/maps`) lists every revision, to download, show or remove. The latest cannot be removed, since it would only come back. Someone who picks an older one stays on it when a new map comes out, but the map and the driving view say it is not the latest. The web map always shows the latest.

A new revision is announced once, though not in the driving view or while sharing or recording.

### Extra 3D details

The app also downloads the [extra 3D details](web.md#extra-3d-details), about 800 KB, after the map, so that the trails never wait for them. They are kept in the app's documents folder and work without a signal. **Extra 3D details** in the layer picker, under Photo, turns them off. If they did not arrive, the same place offers to get them.

The flat map shows a drone picture of the clearing. In 3D its trucks and cabin also stand on the ground, but never in the driving view or while following a truck: they must not be taken for trucks that are there now.

The app asks for a newer one each time it is opened. If it is no longer published, the app deletes its copy. A phone that is signed out or loses access does not ask, so it keeps its copy, as it does the map.

### Formats

The pack says which format it has, and is stored as `map-v1.json`. A change that older apps cannot read gets a new number and a new file. The server must then keep serving the old file to older apps, which send no format, for as long as they are in use.

## Publishing a map

The [private map repository](https://github.com/KB1RMA/no-whining-map) does it from GitHub, with the script below. Merging changed sources there publishes them to the test copy, and its **Publish map** workflow is run by hand for production. Its `updating.md` has the steps. It builds with this repository's `main`.

It can also be done on a computer that has the files from that repository, which offering an older map or withdrawing one needs:

```bash
npm run map:publish -- test
```

```bash
npm run map:publish -- production
```

For production, this only says what would go out and how many trails it has. If that is right, run it again with `--confirm` and that number. The made-up sample is always refused.

It stops if any of the [source files](https://github.com/KB1RMA/no-whining-map) is missing. A map built without one would be wrong without looking wrong: the corrections from the aerial photo, or the drives that show an arrow is disputed, would be left out.

It is called after its year, such as "2027 map". Give a correction a name that says what it is:

```bash
npm run map:publish -- production --name "2027 map, directions checked"
```

If nothing changed since the latest map, nothing is published. Every revision that goes out is also kept in `data/romp-maps/`, named after its id, and so is the map it replaces. If an upload fails halfway, run the same command again to finish it. To offer one that is not on the list, without making it the latest:

```bash
npm run map:publish -- production --earlier data/romp-maps/1798586735617.json
```

To stop offering one, give its id. Phones that have it keep it, marked as not the latest:

```bash
npm run map:publish -- production --withdraw 1798586735617
```

Phones get the latest the next time they are opened with a signal, and the web map the next time its page is opened. The test and production maps are separate: publish to both to keep them the same. To go back, restore the old source files and publish again.

For local development, `npm run dev -w apps/api` puts the pack in the local bucket first.

## Before release

1. If the organizers give terms for the map, put them in `data/romp-license.txt`.
2. Deploy the API, which creates the bucket, then publish the map to it. Until then the app says no map has been published.
3. Give app reviewers the review sign-in, with its address already approved, or they see no trails.
4. Tell attendees to open the app at home and get the map. There may be no signal at the event.

## Not covered

- **The map can still be copied by someone allowed to have it.** A rooted or jailbroken phone can read the file, and Scout > Export trail map writes it as GPX. Remove that button if the organizer wants that.
- A web page left open keeps the map it opened with until it is reloaded.
- A phone that loses access keeps the map it already has, and so does one whose account is deleted.
- The map's date shown in the app is when the pack was made, not when the trails last changed.
