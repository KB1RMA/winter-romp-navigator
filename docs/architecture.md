# Architecture

```
apps/mobile      Expo app for iOS and Android
apps/api         Cloudflare Worker
apps/web         The map in a browser: see web.md
apps/site        The public website, landing page, privacy, terms and support: see site.md
packages/shared  Schemas and types both sides use
packages/ui      React components and styles the website and the API's pages share
scripts          Turns GPX and older maps into the map pack: see map-pack.md
```

## API

| Piece                      | Job                                                                      |
| -------------------------- | ------------------------------------------------------------------------ |
| Worker (`index.ts`)        | Checks access and validates input, then routes                           |
| `GroupRoom` Durable Object | One per group: members, positions and their WebSockets                   |
| `EventHub` Durable Object  | One per event: published and nearby groups, truck counts and group flags |
| D1                         | Announcements, device tokens, accounts and trail reports                 |
| R2                         | Photos in trail reports. Optional                                        |
| Queue                      | Sends push notifications, a few devices at a time                        |

Access has three levels: a signed-in and approved account for attendees, a token per group member, and roles for organizers. Tokens are stored as hashes, and requests are rate-limited to slow down guessing.

Members get updates over a WebSocket. It sends the whole group when it opens and when anyone joins, leaves or changes something, and only one member's position when a truck moves, which is far more often. Published groups and announcements are polled every 15 seconds, which is simpler and quick enough.

Positions are deleted after 12 hours and groups after 5 days. A truck counts as on the trails if its last position is under 15 minutes old and inside `TRAIL_BOUNDS`. The count covers only people sharing their location, so it is a minimum and not a safety check that everyone is out.

## Moderation

What people type is seen by others, so it can be filtered, reported and blocked.

- **Filter**: group and member names, trucks, report notes and names of added obstacles are refused with 400 if they contain a word on the list in `packages/shared/src/language.ts`.
- **Removing someone**: the group leader can put a member out, which closes their connection as leaving does. They can still come back with the code.
- **Flagging a group**: two flags from different devices hide it from `GET /event/groups` and `POST /nearby`. Members see no change. `EventHub` keeps the flags, and forgets them when the group ends.
- **Reports** can be flagged and their authors blocked: see [reports.md](reports.md).

| Request                                  | From      | Does                                                              |
| ---------------------------------------- | --------- | ----------------------------------------------------------------- |
| `DELETE /groups/:code/members/:memberId` | Leader    | Removes a member                                                  |
| `POST /event/groups/:id/flag`            | Attendee  | Flags a group. Sends `X-Reporter`, as reports do                  |
| `GET /organizer/groups/flagged`          | Organizer | Groups with any flag, and those removed                           |
| `POST /organizer/groups/:id/keep`        | Organizer | Clears the flags, and ignores new ones until name or tag changes  |
| `DELETE /organizer/groups/:id`           | Organizer | Hides the group from outsiders for as long as it exists, for good |
| `GET /organizer/groups`                  | Organizer | Every current group's name, tag and counts                        |

"Organizer" is the session of someone whose [role](accounts.md#roles) permits it. The [website](web.md#organizer-tools) has pages for all of this, for reports, and for editing and deleting announcements (`GET`, `PUT`, `DELETE /organizer/announcements`).

Simulated groups cannot be flagged: the server answers 404.

## Radio

A group can set a GMRS/FRS channel or a 2 m or 70 cm ham simplex frequency. Only its members see it. Channel 20 is the event's emergency channel, so the shared schema refuses it as a group's own.

## Joining nearby

People standing together can join without a code. It works through the API and each phone's location, so iPhones and Android phones can find each other.

1. A member opens a window. It closes itself after 10 minutes, or when that member leaves.
2. An approved attendee sends their position and gets the name, tag and id of open groups within about 150 m.
3. They ask to join, and get a token that opens nothing yet. Only its hash is stored.
4. Members see the request in the live group state. When any of them admits it, that token becomes a membership token.

| Request                                | From   | Does                                               |
| -------------------------------------- | ------ | -------------------------------------------------- |
| `PUT /groups/:code/nearby`             | Member | Opens the window, or restarts it at a new spot     |
| `DELETE /groups/:code/nearby`          | Member | Closes it and declines everyone waiting            |
| `POST /groups/:code/requests/:r/admit` | Member | Admits someone                                     |
| `DELETE /groups/:code/requests/:r`     | Member | Declines someone                                   |
| `POST /nearby`                         | Asker  | Lists open groups close by                         |
| `POST /nearby/:id/requests`            | Asker  | Asks to join, and returns the token                |
| `GET /nearby/:id/requests/me`          | Asker  | Says pending, declined or admitted; 404 if expired |
| `DELETE /nearby/:id/requests/me`       | Asker  | Gives up, or leaves if just admitted               |

**Positions can be faked, so being nearby proves nothing. A member recognizing the person is the safeguard.** An approved attendee could also look around from made-up places. So searches are rate-limited, and the window's spot is rounded to about 100 m, which hides exactly where the member is. The asker's position is checked and never stored.

Requests expire after 5 minutes, and a group holds at most 10 at a time.

## Push

The Worker talks to Apple and Google itself (`src/push/`). An announcement is split into queue jobs of 40 devices, because each device is its own request and the free plan allows 50 per run.

- A failed send is retried for that device only, up to five tries or four hours. Repeats carry the same id, so a phone shows the announcement once.
- Devices that removed the app are forgotten. Other errors, such as a wrong key, are logged and never delete anyone.
- Apple limits how often a sender may make a new token, so `EventHub` keeps one for everybody.

Apple needs HTTP/2. Deployed Workers reached it in tests in December 2026, but Cloudflare does not document that, and the local runtime cannot. Push is a convenience: do not rely on it for safety.

## Location

One background task feeds both sharing and recording, so either works while onX or Gaia is on screen. The driver starts it, so "While Using" permission is enough.

Once someone is [let in](accounts.md#who-is-let-in) and has been offered the map, the app explains location, notifications and the camera, one screen each, before the system asks (`PermissionSetup`). It skips what the system has already been asked, and each screen only leads to the prompt, as Apple requires.

How far off a position may be is the phone's own estimate, its `accuracy` in meters. `packages/shared/src/position.ts` holds the limits, which the app, the web map and the API share:

| Error                  | What the group sees                                    |
| ---------------------- | ------------------------------------------------------ |
| Up to 40 m             | A normal truck                                         |
| 40 to 250 m            | A faded truck labeled with its error, such as "±150 m" |
| Over 250 m, or unknown | Nothing new. The last position stays and its age grows |

- The web map's trucks are labels, so a rough one gets a dashed edge instead of fading.
- `model/sharing.ts` decides when to send. A rough position replaces a good one only once the phone has had no good one for a minute, and a good one replaces a rough one right away.
- The API drops positions over the limit too, since older apps still send them. A published group's center still averages every truck: placing it by the good ones could show exactly where one truck is. Where the trucks' errors average over 40 m, or one is unknown, people outside the group see "approximate", but never how far off or because of whom.
- The person sharing is told after a minute without a position good enough to share, and when positions stop getting through.
- Recorded tracks and drive history take only errors up to 30 m, and none that are unknown.
- The 250 m is a judgment, not yet checked at the event. A phone that is wrong but reports a small error is not caught.

**GPS stats** in Map settings shows over the map and the driving view how old, exact and frequent this device's positions are, what asks for them, how many reached the group, and the battery. It is there to compare ways of sharing by what they cost.

- It only logs positions the app gets anyway, and never asks for one, so it does not change what it measures. It keeps counting with the screen off while sharing or recording runs.
- The log is in memory. It starts over when the switch is turned on or the app restarts.
- How often positions come is measured from when something last began asking for them.
- Altitude above sea level, the speed and heading errors, the location permission and the battery come from `modules/device-load`, on iOS only. To compare battery use, unplug the device: the change counts from then.
- iOS does not tell apps how many satellites it uses, nor their signal strength. Only private calls do, which App Review rejects.

A position has a `source` (`app`, `aprs` or `mesh`). Only `app` is used today. An APRS or Meshtastic gateway can later report positions through the same model.

## Map data

`npm run trails` builds one file from several maps, which the phone apps and the web map [download](map-pack.md):

1. **Tidy** (`connect.mjs`): the GPX was drawn by hand. Lines in `data/romp-traced.geojson`, traced from the 2023 photo, replace the stretches they cover, and trail ends up to 25 m short of another trail are joined to it. Names and directions do not change, and the history keeps the lines as drawn.
2. **Merge** (`merge.mjs`): the current GPX decides lines and names. The 2021 map adds difficulty, warnings and arrows where its lines run along the same path. Trails only on the 2021 map stay, marked unconfirmed, unless `data/romp-removed.json` lists them as taken off the map (`removed.mjs`). Where a longer trail has taken in a stretch the 2021 map calls hard or only for when frozen, that stretch keeps its own entry (`warnings.mjs`), so the warning is not lost. It runs the way its trail does, and never makes a junction.
3. **Directions** (`directions.mjs`): `data/romp-directions.json` settles which way each trail on the current map runs, and wins over the 2021 arrows and the drives. The build stops when a line no longer starts and ends where it is listed.
4. **Check**: where it does not, if a recorded drive passes an arrow the wrong way, or runs 30 m against a trail's arrows, those arrows are hidden and the trail is marked disputed.
5. **History** (`history.mjs`): each year is compared with the one before by where trails run, not by name.
6. **Network** (`network.mjs`): where trails meet, the ways out of each junction, and grades. It goes in the same file.

To correct another road, add a line to `romp-traced.geojson` with its `trailId`. Trace only what the photo clearly shows.

Aerial photos are public domain, from the USGS National Map. Terrain comes from lidar: see [terrain.md](terrain.md).

## Menu and account

Every tab has the same two buttons, from `components/TabHeader.tsx`: a menu at the top left, and the account at the top right. Both are the system's own, through `Stack.Toolbar`. The menu holds map settings, the organizer tools a role permits, and the legal pages. It shows how many people are waiting to be let in.

Each organizer tool is a screen of its own under `app/organizer/`. `/account` is only about the person signed in. The map's header is see-through, so anything at the top of a map is placed with `useTopEdge`.

## Map settings

The layer picker holds what people change while looking at a map: flat or 3D, the ground and photo year, and which layers show. What is set once is on `/map-settings`, which opens from the picker and from the menu: trail style, hill height, the wrong-way warning, and the speed and GPS stats. Which trail map is shown, and which are on the device, is on `/maps`, which opens from there. Put a new setting there unless its effect has to be seen on the map while choosing.

## Trail style

`model/mapStyle.ts` holds what every map draws: flat, driving, 3D and web.

- Arrows are drawn only on trails that run one way for their whole length. Where something is known but not settled, the trail gets a `?`. No setting turns either off or makes them appear later.
- People choose line thickness, colors, dimming, word and arrow size, how far out markings appear, and how the chosen trail stands out. `model/trailStyle.ts` holds the choices and `/map-settings` changes them.
- The choices are saved in `MapLayers.trailStyle`, which older settings lack. `resolveTrailStyle` fills in whatever is missing or unknown.
- Changes apply to running maps. 3D uses `applyTrailStyle`, which only sets properties and zoom ranges: a layer removed and added again would cover those above. A layer that only some choices show, such as the glow, is always there.
- Dimming darkens the ground pictures, never anything drawn over them.
- Frozen-only trails keep a color of their own, even when every other trail has the same one.
- Purple means simulated and gray means old in every style, so trails use neither.
- The web map has no settings screen and uses the standard style.

## Trail list and drive history

The Trails tab lists the points of interest and every trail. `/poi/<id>` shows a point of interest with its own conditions and photos, and `/trail/<id>` shows a trail: its facts and profile, what people reported on it, the points of interest it passes, the years it was driven and which yearly maps had it. `npm run trails` puts `mapYears`, `formerNames` and `rerouted` on each trail by comparing lines, so a first year is the first map we have that shows it, not the year it was cut.

`model/driven.ts` works out what was driven. While the driving view is open, or location is shared or recorded, positions near the trails are saved as crumbs: a place and the line of travel. A trail counts for a year when crumbs heading along it cover three quarters of it, so crossing one does not. Recorded tracks count too, and people can switch a year on by hand. Only the crumbs and those switches are saved, on the device. Nothing is sent, and the Trails tab can forget the crumbs.

## Driving view logic

Pure functions in `apps/mobile/src/model`, tested with made-up drives in `navigation.test.ts`:

| File             | Answers                                                         |
| ---------------- | --------------------------------------------------------------- |
| `trailMatch.ts`  | Which trail is this truck on, and which way is it going?        |
| `lookAhead.ts`   | What is the next junction and grade?                            |
| `hills.ts`       | How steep is the ground, and where are the hills?               |
| `network.ts`     | Is this way allowed, against a one-way direction, or not known? |
| `practice.ts`    | Where would a made-up truck be now?                             |
| `steadyClock.ts` | How old is this position, whatever the phone's clock says?      |

- `matchFix` takes one position at a time and keeps a belief for every trail. Evidence counts by distance driven, so a parked truck learns nothing from GPS drift.
- Positions for these views are dated by `steadyClock.ts`, which never runs back. A position dated in the future, or a phone clock set back, cannot make an old position look current. Positions that are shared or saved keep the time the phone gave them.
- A trail is named only when it clearly beats the others. Otherwise the answer is `off`, `unsure` or `old`, and there is nothing ahead to show.
- Many names share the same ground. The longest is the current trail, and the rest are `alsoNamed`.
- Only a settled direction can be `allowed` or `against`. If any name on the same ground is disputed, the answer is `unconfirmed`.
- The warning comes after 25 m the wrong way, because turning around and crossing a trail look the same at first. A turn onto a one-way trail is marked before the junction.

## Driving view

`/drive` is a full screen outside the tabs. `useDrive` feeds positions through the logic above once a second, and `DriveMap` moves the camera to match.

- MapLibre Native has no 3D terrain, so the view is a tilted map over lidar shading, not real hills. Real hills have a view of their own: see [relief-3d.md](relief-3d.md).
- As on every map, the view never disagrees with the cards about direction: see [Trail style](#trail-style).
- Hidden layers stay mounted. One added again later would cover the trails. The terrain and photo share one layer and swap its picture, since each takes up to 64 MB of memory unpacked.
- `course` is the way the truck last moved, and `facing` the way it points. The view follows `facing`, so sliding back down a hill does not spin the map.
- iOS fits an area to the current tilt, so the map is flattened before it shows the whole event.
- `driveView.ts` decides what fingers do. Pinching or tilting changes the view and keeps following. Dragging or turning stops following. Either way the view stays put until **Back to my truck**, which also restores the starting zoom and tilt. It does not go back by itself.
- The compass switches between heading up and north up, and the choice is saved on the device. Each keeps its own tilt while the screen is open. Its letters come from `course`, and turn into `?` when that is unknown or old.
- Once someone moves the whole-area view, nothing moves it back until they ask for it again.
- On iOS, `modules/map-tilt` adds a tilt gesture that works with the fingers apart. MapLibre's own loses to the first hint of a pinch. It hands the tilting back to MapLibre by a private method name; if an update renames that, the map falls back to MapLibre's gesture. Android has a setting for this, not changed yet: `shoveGestureDetector.maxShoveAngle`, 20 degrees.
- Gestures are judged by how the map moved, not by counting fingers: over the map, iOS tells React Native about only one of them.

`/drive?practice=<trail id>` drives a made-up truck, for trying the view away from the event. It is offered only in demo mode, a switch under Developer in Map settings that is off until someone turns it on. Demo mode is also needed to start a simulation. It replaces GPS inside `useDrive` only, so its positions cannot reach sharing or recording. A purple bar marks it the whole time; tapping it shows its buttons.

- It plays the event as it is: 3 to 5 trucks close together at walking pace, slower on slopes. At the foot of a steep hill or on rough ground a truck may stop, slide back and try again, and everyone behind waits.
- `practice.ts` moves every truck one second at a time. The same trail always plays the same way, so a drive can be repeated and tested.
- It never picks a one-way trail the wrong way, but "Turn around" does, to show the warning.

## Simulated groups

For trying the app away from the event, an organizer can put made-up groups on everyone's map from Simulation in the menu. At least one moves, one is stopped, and one goes quiet after 2 minutes so its position gets old. They can also add simulated members to their own group.

| Endpoint                              | Who       | What                                       |
| ------------------------------------- | --------- | ------------------------------------------ |
| `GET /organizer/simulation`           | Organizer | What is running, or null                   |
| `PUT /organizer/simulation`           | Organizer | Starts one, replacing any already running  |
| `DELETE /organizer/simulation`        | Organizer | Stops it and deletes everything it made    |
| `GET /groups/:code/simulated-members` | Member    | The simulated members added to their group |

Simulated groups come from `GET /event/groups` like real ones.

- **Off for the real event.** The `SIMULATION` variable in `wrangler.jsonc` is `off` at the top level and `on` for `test`; `npm run dev` turns it on locally. Where it is off, the organizer endpoints answer 403 even with the right key, and nothing simulated is ever returned. A test checks both.
- **Always marked.** Groups and members carry `simulated`, their names start with "Simulated" for app versions that don't know that field, and the app draws them in purple under a banner.
- **Kept apart.** `EventHub` stores one record of its own, never a group or a member. So simulated trucks can't reach the truck counts, be asked to join, or trigger a notification.
- **Nothing runs in the background.** Positions are worked out from the start time when someone asks. An alarm deletes the record when time is up.

The server has no trail map, so the app sends a few routes when a simulation starts, and they are deleted with it. Routes use only trails with a settled direction. On a trail that is one-way because of its arrows, the route follows the arrows, because the line may be drawn against them. At the end of a one-way route the trucks wait, then start over from the beginning.

## Trail reports

People say what an obstacle is like, with an optional note and photo. See [reports.md](reports.md).

## Accounts

People sign in with Apple, Google, Facebook, a code by email or a passkey, through the Better Auth library running in the Worker. The map, groups, news and reports need it, and approval. Passkeys belong to the API's domain, so moving it ends them. See [accounts.md](accounts.md).
