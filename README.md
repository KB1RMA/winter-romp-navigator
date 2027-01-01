<div align="center">

<a href="https://nowhining.me"><img src="docs/store/play-feature-graphic.png" alt="No Whining: trail map and group finder" width="100%"></a>

### Know the trail. See each other.

A companion app for the Winter Romp off-road event, with its trail map and one-way directions,<br>location sharing so you can see each other on the trails, and news from the organizers.

[**Website**](https://nowhining.me) · [**Web map**](https://map.nowhining.me) · [**Support**](https://nowhining.me/support) · [**Privacy**](https://nowhining.me/privacy)

[![Lint, types, tests and build](https://github.com/KB1RMA/winter-romp-navigator/actions/workflows/validate.yml/badge.svg)](https://github.com/KB1RMA/winter-romp-navigator/actions/workflows/validate.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0--only-1F3D2B)](LICENSE)

</div>

Only registered Winter Romp attendees are approved for access. [Register for the event](https://winterromp.me), then [sign in or create an account](https://api.nowhining.me/account). It works next to onX and Gaia rather than replacing them.

<p align="center">
  <img src="docs/media/phone.jpg" alt="Driving view on a phone: the next junction, a one-way warning and the current trail" width="25.5%">
  &nbsp;
  <img src="docs/media/tablet-landscape.jpg" alt="Driving view on a tablet held sideways, with the panels beside the map" width="70.1%">
</p>

<p align="center"><sub>Screens show a sample map with made-up trails.</sub></p>

## What it does

| Feature             | What you get                                                                                                                                                                                         |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🗺️ **Map**          | Trails, places, lidar terrain, contours, water and aerial photos from five years, all stored on the device, so it works with no signal                                                               |
| 🚙 **Driving view** | For a phone or tablet on the windshield: the trail you are on, the next junction and one-way warnings                                                                                                |
| 👥 **Groups**       | Join with a QR code, link or code, or ask a group standing next to you, and see each other live. A group can list its GMRS/FRS channel or ham frequency, and publish itself to everyone at the event |
| 📣 **News**         | Announcements from the organizers, sent as push notifications                                                                                                                                        |
| ⚠️ **Reports**      | What an obstacle is like right now, with a note or photo. Works without signal and sends later                                                                                                       |
| ⛰️ **3D view**      | The hills themselves, from [lidar](docs/relief-3d.md), for the whole area or one trail. It can also follow a truck                                                                                   |
| 🌲 **Trails**       | Every trail in a list, with its facts, reports, the years you drove it and the first map that had it                                                                                                 |
| 📍 **Scout**        | Record a trail, mark its direction and difficulty, and export it as GPX                                                                                                                              |

It runs on phones and tablets, upright and sideways. On a tablet the controls sit beside or below the map, and the screen stays on. To try the driving view from home, turn on demo mode in Map settings (in the menu at the top left), which adds practice drives.

The [web map](docs/web.md) has the map in 2D and 3D, trails, your location, a driving view, news, reports and groups. Sharing or recording a location, offline use and notifications need the app.

## Ground rules

People drive by this map and share where they are, so:

- **No guessed directions.** An arrow is drawn only when the direction is settled. Anything else shows as unconfirmed.
- **No stale positions passed off as current.** Every position shows its age.
- **Sharing is opt-in.** It is off until you turn it on, and turns itself off.

The [privacy policy](https://nowhining.me/privacy) has the details.

## Development

An [Expo](https://expo.dev) app for iOS and Android, with an API, web map and website on Cloudflare Workers, written in TypeScript. The map build scripts are JavaScript and Python.

```
apps/mobile      Expo app for iOS and Android
apps/api         Cloudflare Worker
apps/web         The map in a browser
apps/site        The public website
packages/shared  Schemas, types and theme used by all of them
packages/ui      Components the website and the API pages share
scripts          Turns GPX and older maps into the map pack
```

### Run it

Needs Node 24, plus Xcode or Android Studio.

```bash
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run dev -w apps/api
npm run ios -w apps/mobile
```

Use `npm run android -w apps/mobile` for Android. To see other groups on the map, turn on demo mode in Map settings, sign in with an administrator's account, choose Simulation in the menu at the top left and start one. It works locally and on the test backend, never for the real event. On a real device, set `EXPO_PUBLIC_API_URL` to your computer's address (see `apps/mobile/.env.example`). Administrators are the addresses in `ADMIN_EMAILS` in `.dev.vars`, and `npm run dev` prints the code each one signs in with.

Before opening a pull request, run `npm run lint`, `npm run type:check` and `npm test`.

The official trail map is not public and never will be: the organizers allow it only for registered attendees. It lives in a [private repository](https://github.com/KB1RMA/no-whining-map), and a fresh clone builds a made-up sample.

## Documentation

| Guide                                                                                             | Covers                                                              |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [Architecture](docs/architecture.md)                                                              | How the pieces fit: API, moderation, radio, joining nearby and push |
| [Accounts](docs/accounts.md)                                                                      | Sign-in, approval and roles                                         |
| [Map download](docs/map-pack.md)                                                                  | The map pack and how to publish it                                  |
| [Trail reports](docs/reports.md)                                                                  | Reports, photos and flagging                                        |
| [Web map](docs/web.md)                                                                            | The browser version and organizer tools                             |
| [Terrain](docs/terrain.md)                                                                        | Elevation and aerial photo sources                                  |
| [3D view](docs/relief-3d.md)                                                                      | How the hills are drawn                                             |
| [Deploying](docs/deploying.md)                                                                    | Cloudflare, the test backend, push notifications and app builds     |
| [Releases](docs/releases.md)                                                                      | Versioning and shipping the services and apps                       |
| [App Store](docs/app-store.md), [Play Store](docs/play-store.md), [sideloading](docs/sideload.md) | Getting the app onto devices                                        |

## License

Copyright (C) 2026 Christopher Snyder.

This program is free software: you can redistribute it and/or modify it under the terms of version 3 of the GNU Affero General Public License, as published by the Free Software Foundation. It is distributed without any warranty; without even the implied warranty of merchantability or fitness for a particular purpose. See [LICENSE](LICENSE).

The license covers this project's code. Libraries, fonts and public map data keep their own terms (see [docs/terrain.md](docs/terrain.md) for the data sources), and the official trail map is not part of this repository.
