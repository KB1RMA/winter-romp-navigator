# No Whining

A companion app for the Winter Romp: the trail map with one-way directions, where your group is, and announcements from the organizers. It works next to onX and Gaia rather than replacing them.

- **Map**: trails, places, lidar terrain, contours, water and aerial photos from five years, all stored on the device, so it works with no signal.
- **Groups**: join with a QR code, link or code, or ask a group standing next to you, and see each other live. A group can say which GMRS/FRS channel or ham frequency it uses. A group can also publish itself to everyone at the event.
- **News**: announcements, sent as push notifications. The menu at the top left of every tab has map settings, and the organizer tools for those with a role.
- **Scout**: record a trail, mark its direction and difficulty, and export it as GPX.
- **Driving view**: for a phone or tablet on the windshield. Shows the trail you are on, the next junction and one-way warnings. To try it from home, turn on demo mode in Map settings, which adds practice drives.
- **Reports**: what an obstacle is like right now, with a note or photo. Works without signal and sends later.
- **3D view**: the hills themselves, from lidar, for the whole area or one trail. It can also follow a truck. See [docs/relief-3d.md](docs/relief-3d.md).
- **Trails**: every trail in a list, with its facts, reports, the years you drove it and the first map that had it.

Phones and tablets, upright and sideways. On a tablet the controls sit beside or below the map, and the screen stays on.

## Run it

Needs Node 24, plus Xcode or Android Studio.

```bash
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run dev -w apps/api
npm run ios -w apps/mobile
```

Use `npm run android -w apps/mobile` for Android. To see other groups on the map, turn on demo mode in Map settings, sign in with an administrator's account, choose Simulation in the menu at the top left and start one. It works locally and on the test backend, never for the real event. On a real device, set `EXPO_PUBLIC_API_URL` to your computer's address (see `apps/mobile/.env.example`). Administrators are the addresses in `ADMIN_EMAILS` in `.dev.vars`, and `npm run dev` prints the code each one signs in with.

Before opening a pull request, run `npm run lint`, `npm run type:check` and `npm test`.

## Update the trail map

The official map is private until the organizer approves publishing it, so everything matching `data/romp*` is ignored by git, and the apps do not have it built in: they [download it](docs/map-pack.md) after sign-in. Without the private files, the pack holds a made-up sample.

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

Then send it to the phones and the web map, with no app release or deployment: see [the map download](docs/map-pack.md#publishing-a-map).

```bash
npm run map:publish -- production
```

It publishes only once you confirm the number of trails.

## Deploying

### Addresses

| Address                    | What                                  | Worker                 |
| -------------------------- | ------------------------------------- | ---------------------- |
| `nowhining.me` (and `www`) | Landing page, privacy, terms, support | `winter-romp-site`     |
| `api.nowhining.me`         | API, and the account page             | `winter-romp-api`      |
| `api-test.nowhining.me`    | Test API                              | `winter-romp-api-test` |
| `map.nowhining.me`         | Web map                               | `winter-romp-web`      |
| `map-test.nowhining.me`    | Test web map                          | `winter-romp-web-test` |

Each is a custom domain in that Worker's `wrangler.jsonc`, so deploying creates its DNS record and certificate. The `workers.dev` addresses are off.

### Website (Cloudflare)

`apps/site` is the landing page and the pages the store listings link to. From there, run `npm run deploy`, then `npx wrangler secret put SUPPORT_EMAIL` for the contact address they show. To deploy from GitHub, add the same two Cloudflare secrets as for the API, and set the repository variable `DEPLOY_SITE` to `true`. A [services release](docs/releases.md) then deploys it. The first time, deploy it before the API, which sends `/privacy`, `/terms` and `/support` there.

### API (Cloudflare)

Once, from `apps/api`:

1. `npx wrangler d1 create winter-romp`, then put the id it prints in `wrangler.jsonc`.
2. Turn on R2 in the Cloudflare dashboard (see [Setting up photos](docs/reports.md#setting-up-photos)), run `npx wrangler queues create winter-romp-push`, then `npm run deploy`. It creates the photo bucket if it is missing, applies the migrations and deploys.
3. Set the secrets `AUTH_SECRET`, a long random value such as from `openssl rand -base64 32`, and `ADMIN_EMAILS`, the addresses of the first [administrators](docs/accounts.md#roles), with `npx wrangler secret put <NAME>`.
4. In GitHub, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the `production` environment, and the repository variable `DEPLOY_API` set to `true`. `staging` deploys only from `main`, and `production` only from `main` and `services-v*` tags, after a reviewer's approval.

After that, a [services release](docs/releases.md) deploys the API. The Cloudflare token needs edit access to Workers Scripts, D1, Queues and Workers R2 Storage. Without the last one, the deployment stops before it changes anything and says so. For the custom domains, it also needs Workers Routes edit access on the `nowhining.me` zone.

### Website

The map, news, reports, groups and moderation also run in a browser, for people who have been let in. See [docs/web.md](docs/web.md).

### Test backend

A hosted copy with its own data, for trying the app on real devices. Put `AUTH_SECRET` and `ADMIN_EMAILS` in `apps/api/.dev.vars.test` (ignored by git), then run `npm run deploy:test -w apps/api`. Build the app with `EXPO_PUBLIC_API_URL` set to `https://api-test.nowhining.me`.

To deploy it automatically too, set the GitHub variable `DEPLOY_TEST_API` to `true`. Add the same two Cloudflare secrets to the `staging` environment, which is what GitHub calls this copy. Either one can be on without the other. After that, merging API changes to `main` updates the test backend. Those three stay on the Worker, so GitHub never needs them; run `npm run deploy:test -w apps/api` again to change them.

### Signing in

Groups, news and reports need an account, so set up at least one way to sign in: [codes by email](docs/accounts.md#setting-up-resend), or [Apple, Google and Facebook](docs/accounts.md#setting-up-apple-google-and-facebook). To try it all without any of them, see [Testing](docs/accounts.md#testing).

### Push notifications

The Worker sends straight to Apple and Google. Each is optional; without its secrets, those devices are skipped. Set the secrets from `apps/api`.

**iPhone and iPad** need a paid Apple Developer account:

1. Create a key for the Apple Push Notifications service, for both sandbox and production, and download the `.p8` file.
2. `npx wrangler secret put APNS_KEY < AuthKey_XXXXXXXXXX.p8`
3. `npx wrangler secret put APNS_KEY_ID` (the key's 10 characters) and `npx wrangler secret put APNS_TEAM_ID`.

**Android** needs a free Firebase project, used only for delivery:

1. Add an Android app named `me.nowhining.navigator` and download `google-services.json` to `apps/mobile`. Git ignores it, and `app.config.js` picks it up. A production Android build on EAS fails without it.
2. Create a service account key, then `npx wrangler secret put FCM_SERVICE_ACCOUNT < service-account.json`.

Never commit the `.p8` or service account files. Cloudflare's local runtime can't reach Apple, so test real iPhone notifications from a deployed Worker.

### Apps (Expo EAS)

Builds hold no trail map, so any computer can make them. [Publish the map](docs/map-pack.md#publishing-a-map) to the server they use.

```bash
npx eas-cli@latest init
npx eas-cli@latest build --profile preview
```

Set `EXPO_PUBLIC_API_URL` as an EAS environment variable first.

### Android APK (GitHub release)

For people who install the app without a store, merging the app's release pull request publishes a signed APK as a GitHub release. See [releases](docs/releases.md), and [sideloading](docs/sideload.md) for its signing key.

## License

Copyright (C) 2026 Christopher Snyder.

This program is free software: you can redistribute it and/or modify it under the terms of version 3 of the GNU Affero General Public License, as published by the Free Software Foundation. It is distributed without any warranty; without even the implied warranty of merchantability or fitness for a particular purpose. See [LICENSE](LICENSE).

The license covers this project's code. Libraries, fonts and public map data keep their own terms (see [docs/terrain.md](docs/terrain.md) for the data sources), and the official trail map is not part of this repository.
