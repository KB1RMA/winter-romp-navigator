# Architecture

```
apps/mobile      Expo app for iOS and Android
apps/api         Cloudflare Worker
packages/shared  Schemas and types both sides use
scripts          Turns GPX and older maps into the bundled map data
```

## API

| Piece                      | Job                                                                        |
| -------------------------- | -------------------------------------------------------------------------- |
| Worker (`index.ts`)        | Checks access and validates input, then routes                             |
| `GroupRoom` Durable Object | One per group: members, positions and their WebSockets                     |
| `EventHub` Durable Object  | One per event: which groups are published or open nearby, and truck counts |
| D1                         | Announcements and device tokens                                            |
| Queue                      | Sends push notifications, a few devices at a time                          |

Access has three levels: an event code for attendees, a token per group member, and one organizer key. Tokens are stored as hashes, and requests are rate-limited to slow down guessing.

Members get updates over a WebSocket. Published groups and announcements are polled every 15 seconds, which is simpler and quick enough.

Positions are deleted after 12 hours and groups after 5 days. A truck counts as on the trails if its last position is under 15 minutes old and inside `TRAIL_BOUNDS`. The count covers only people sharing their location, so it is a minimum and not a safety check that everyone is out.

## Radio

A group can set a GMRS/FRS channel or a 2 m or 70 cm ham simplex frequency. Only its members see it. Channel 20 is the event's emergency channel, so the shared schema refuses it as a group's own.

## Joining nearby

People standing together can join without a code. It works through the API and each phone's location, so iPhones and Android phones can find each other.

1. A member opens a window. It closes itself after 10 minutes, or when that member leaves.
2. Someone with the event code sends their position and gets the name, tag and id of open groups within about 150 m.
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

**Positions can be faked, so being nearby proves nothing. A member recognizing the person is the safeguard.** Someone with the event code could also look around from made-up places. So searches are rate-limited, and the window's spot is rounded to about 100 m, which hides exactly where the member is. The asker's position is checked and never stored.

Requests expire after 5 minutes, and a group holds at most 10 at a time.

## Push

The Worker talks to Apple and Google itself (`src/push/`). An announcement is split into queue jobs of 40 devices, because each device is its own request and the free plan allows 50 per run.

- A failed send is retried for that device only, up to five tries or four hours. Repeats carry the same id, so a phone shows the announcement once.
- Devices that removed the app are forgotten. Other errors, such as a wrong key, are logged and never delete anyone.
- Apple limits how often a sender may make a new token, so `EventHub` keeps one for everybody.

Apple needs HTTP/2. Deployed Workers reached it in tests in December 2026, but Cloudflare does not document that, and the local runtime cannot. Push is a convenience: do not rely on it for safety.

## Location

One background task feeds both sharing and recording, so either works while onX or Gaia is on screen. The driver starts it, so "While Using" permission is enough.

A position has a `source` (`app`, `aprs` or `mesh`). Only `app` is used today. An APRS or Meshtastic gateway can later report positions through the same model.

## Map data

`npm run trails` builds one file from several maps:

1. **Merge** (`merge.mjs`): the current GPX decides lines and names. The 2021 map adds difficulty, warnings and arrows where its lines run along the same path. Trails only on the 2021 map stay, marked unconfirmed.
2. **Check**: an arrow that a recorded drive goes against is hidden, and its trail is marked disputed.
3. **History** (`history.mjs`): each year is compared with the one before by where trails run, not by name.

Aerial photos are public domain, from the USGS National Map.

## Simulated groups

For trying the app away from the event, an organizer can put made-up groups on everyone's map from Organizer tools. At least one moves, one is stopped, and one goes quiet after 2 minutes so its position gets old. They can also add simulated members to their own group.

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

## Accounts

Signing in is optional and matches people to their registration by email address. Access is open to everyone for now. See [accounts.md](accounts.md).
