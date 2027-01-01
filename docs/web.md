# Website

The map in a browser, what attendees share, and the organizer tools. It looks like the app: the map with round buttons for the layers, for showing all trails, for [your location](#your-location) and for the [driving view](#driving-view), tabs for **Map**, **Trails**, **Group** and **News**, and on every view a menu at the top left and your account at the top right. The menu has trail conditions, the organizer tools a role permits, and links to the [public website](site.md) with its privacy, terms and support pages. The map starts in 3D over the aerial photo; the layer picker changes that, and the browser remembers. **Other groups** there hides published groups' pins from the map, not from the list. Once the browser has joined your group, the map shows its members instead, whatever the switch says. Until then it cannot tell which published group is yours, so that pin is hidden too.

The phone app still does everything that needs a phone on the trails: sharing or recording a location, practice drives, offline use and notifications. A browser can watch a group, but never shares a position. It shows in the group as watching, never leads it, and is left behind when signed out of the site or another account signs in. A group ends when only browsers are left.

It is served at `map.nowhining.me`, and the test copy at `map-test.nowhining.me`. It is `apps/web`, built with Vite and `maplibre-gl`. It imports the phone app's models, map style, 3D engine and bundled files, and downloads the same [trail map](map-pack.md) from the API each time the page opens.

## How it is put together

[TanStack Router](https://tanstack.com/router) with a file per view in `src/routes`. `routeTree.gen.ts` is written by its Vite plugin: commit it, and don't edit it.

| Address            | Shows                               |
| ------------------ | ----------------------------------- |
| `/`                | The map                             |
| `/drive`           | [Driving view](#driving-view)       |
| `/layers`          | What the map draws                  |
| `/trails/:trailId` | One trail                           |
| `/trails`          | Every trail                         |
| `/places/:placeId` | Reports on a place                  |
| `/reports`         | Latest conditions                   |
| `/news`            | Announcements                       |
| `/groups`          | Groups                              |
| `/me`              | Your account                        |
| `/organizer/…`     | [Organizer tools](#organizer-tools) |

Views are built from the components in `src/components/ui`: buttons, cards, fields, panels, notices and text. Add to those rather than writing a plain `<button>` or `<input>` in a view. Every component's styles are in a [CSS Module](https://vite.dev/guide/features#css-modules) beside it, such as `Menu.module.css`, and `styles.css` holds only the page itself. The shared components' styles are in the `shared` [cascade layer](https://developer.mozilla.org/docs/Web/CSS/@layer), so a view's own module wins over them without a stronger selector. A misspelled `styles.name` is not an error, so check the page.

Each view, the map engine, and React are separate chunks. Loading uses React Suspense: views get a skeleton and the map gets a bouncing truck.

## Your location

**Show my location** puts this device on the normal map. It is off until someone presses it, so that nobody is asked for permission just for looking, and pressing it again stops it. Reloading the page or opening the organizer tools also turns it off.

- `components/MyLocation.tsx` uses the same rules as the driving view below: nothing is sent or saved, and the truck turns gray when its position is old or rough, with a message that says which and how old.
- The map goes to the truck once, when it is found, and then stays where it is put. Trails still open when tapped.
- While the driving view is open it takes over, so only one of them uses the position.

## Driving view

`/drive` shows where this device is on the map, which trail that is and what comes next, as the app's driving view does. It is for someone without the app, such as an organizer checking the trails. The arrow button on the map opens it.

- It uses the app's rules and words (`model/trailMatch.ts`, `lookAhead.ts` and `driveText.ts`) and follows the truck with the same code (`components/reliefFollow.ts`): see [architecture.md](architecture.md#driving-view-logic).
- The browser asks for permission when it opens, and it only works over HTTPS. Location stops when it closes. Nothing is sent or saved.
- The truck turns gray, and the card says how old the position is, after 10 seconds without one. A browser may say nothing while a truck is parked, so `location.ts` then asks again. Ages come from a clock that never runs back (`steadyClock.ts`, shared with the app), so a phone whose time is wrong or gets corrected cannot make an old position look current.
- It needs the phone's precise location: **Precise** when Chrome on Android asks, and **Precise Location** for Safari in an iPhone's settings. Without it the card says **Weak GPS**.
- It keeps the screen on where the browser allows. With the screen off or another app in front, a browser gets no positions.
- Driving against a one-way trail turns the card red. There is no sound, unlike in the app.
- More than about 3 km from every trail, the map stays on the trails and the card says **Not at the event**.
- The page has to be opened with a signal. It keeps working without one until it is reloaded or the browser drops it.

## The API

The site reaches the API through a service binding named `API` in `wrangler.jsonc`, under `/api`. `worker/calls.ts` lists every call it passes on; nothing else gets through. A browser's session is a cookie that scripts cannot read, and the Worker puts it where the API looks for it. Changes are refused unless they come from the site itself.

News, reports and groups need a sign-in and [approval](accounts.md#who-is-let-in), as in the app. **Deploy the API before the site**: the binding needs that Worker, and the API's database changes must be there.

## Organizer tools

Each is a page of its own, opened from the menu, for people with a [role](accounts.md#roles). The menu shows how many people are waiting to be let in, as does the browser tab's title for administrators who left **Requests to join** on. `src/organizerTools.ts` lists the pages and the permission each needs.

| Address                    | Does                                                                        | Needs      |
| -------------------------- | --------------------------------------------------------------------------- | ---------- |
| `/organizer/requests`      | Answers requests to join, and links them to registrations                   | `people`   |
| `/organizer/people`        | Lists and searches accounts; gives and takes away their roles               | `people`   |
| `/organizer/registrations` | Imports registrations, searches them and unlinks accounts                   | `people`   |
| `/organizer/roles`         | Gives a role to an address, before or after it has an account               | `roles`    |
| `/organizer/flagged`       | Keeps or removes flagged reports and groups. `?show=all` lists every report | `moderate` |
| `/organizer/announce`      | Sends, edits and deletes announcements                                      | `announce` |
| `/organizer/trucks`        | Counts trucks on the trails; lists every current group, and can hide one    | `moderate` |

These were under `/admin`, which still leads here: the emails and account page that the API sends link to it. Simulation is only in the app.

The list of groups has published ones, and others only while they are sharing, reported or hidden. Member names, positions and group codes are not shown to anyone outside the group. Reports carry no account, so their authors cannot be banned.

## Who can see it

The official map is private, and its organizer allows it only for registered members of the event. Everyone who has been [let in](accounts.md#who-is-let-in) signs in with the same [account](accounts.md) as in the app. Having an account is not enough: everyone else is sent to the [account page](accounts.md#getting-in-step-by-step), which asks who they are. The Worker checks this on every request, so no file is served first.

`"MEMBERS": "on"` in `apps/web/wrangler.jsonc` turns this on, for the real site and the test copy. `MAP_MEMBERS` in `apps/api/wrangler.jsonc` must be the same, so that approval emails link to the map. [Register the site's return addresses](accounts.md#setting-up-apple-google-and-facebook) with each provider.

### Cloudflare Access instead

The Worker also lets in anyone with a token from [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), if it is [set up](#set-up-a-site) for that site. With `MEMBERS` off, that is the only way in, and a site without it answers with an error instead of the map. Access opens the site but not the trail map, which the API gives only to people signed in with an account that has been let in. With both on, the Access application must not cover the whole site, or it asks first.

The site passes `/account` and `/v1/auth` on to the API, for members and for anyone Access let in.

## Accessibility

`npm run test:e2e -w apps/web` builds the site, opens every view and organizer page in a browser, and checks each with axe in light and dark, on a phone and a desktop. `e2e/api.ts` answers in place of the API, with made-up people, groups and reports. Add a line to `VIEWS` in `e2e/accessibility.e2e.ts` for a new view. ESLint checks the components too: see [site.md](site.md#accessibility).

axe cannot judge what is drawn on the map itself.

## Run it

```bash
npm run dev -w apps/web      # while editing
npm run preview -w apps/web  # the built site through the Worker, without Access
```

`dev` has no API behind it and shows the map in `data/romp-pack.json`, which `npm run trails` writes. `preview` gets the map from the API, so run `npm run dev -w apps/api` beside it and sign in at `/account`.

### Extra 3D details

Places shown more closely than the aerial photo and terrain can. The code calls this the close-up. So far it holds one place, made from drone pictures.

With the photo ground, the map lays a drone picture of the clearing, taken February 17, 2023, over the aerial photo. In 3D its trucks and cabin stand on the surveyed ground at their real height, whatever the hill scale. **Extra 3D details** in the layer panel turns it off. The phone apps [show it too](map-pack.md#extra-3d-details).

It shows attendees' trucks, so it is as private as the [trail map](map-pack.md): git and phone app builds leave out `data/drone`, no build holds it, and the API hands it from the same private bucket only to people who have been let in. Where none is published, the button does not show. If the download fails, the layer panel says so and can try again.

It was placed by the cabin and fire ring in the 2023 aerial photo, to within about a meter. To publish it, on a computer that has `data/drone/close-up.json`:

```bash
npm run close-up:publish -- test
```

```bash
npm run close-up:publish -- production
```

Get the organizer's permission first. It is one file, so publishing again replaces all of it at once.

To take it away, delete that file, from `apps/api`. The real one is in `winter-romp-map-pack`, the test one in `winter-romp-map-pack-test`:

```bash
npx wrangler r2 object delete winter-romp-map-pack/close-up.json --remote
```

Nobody can download it after that. Each page already open keeps it until it is reloaded, and each phone until the app is next opened with a signal. A phone that is signed out, or no longer let in, never asks again and keeps its copy.

## Set up a site

These are for the test copy, `winter-romp-web-test`. For the real one, `winter-romp-web`, use `deploy` and `--env=""`.

1. Deploy the API and [publish the map](map-pack.md#publishing-a-map) to it. The site has no trails of its own.
2. Deploy: `npm run deploy:test`. With `MEMBERS` on, this is all it needs.
3. Only for Cloudflare Access: in the Cloudflare dashboard, open **Workers & Pages**, the Worker, then **Access**. Choose **Protect this Worker behind Access**, **All traffic**, and check that the application covers the `nowhining.me` address. Add a policy naming who may see the map. This needs Zero Trust turned on for the account.
4. Give the Worker the application's audience (AUD) tag and your team domain:

   ```bash
   npx wrangler secret put ACCESS_AUD --env test
   npx wrangler secret put ACCESS_TEAM_DOMAIN --env test   # https://<team>.cloudflareaccess.com
   ```

## Deploy from GitHub

Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the same two the API uses) to the `staging` environment for the test copy, and to `production` for the real one. The token needs edit access to Workers Scripts, and Workers Routes on the `nowhining.me` zone. Then set the variable `DEPLOY_TEST_WEB` or `DEPLOY_WEB` to `true`.

After that, merging to `main` updates the test copy, and a [services release](releases.md) the real one. The Access secrets stay on the Worker, so GitHub never needs them.

## Update the map

[Publish it](map-pack.md#publishing-a-map), as for the phones. The site needs no deployment: it shows the new map the next time the page is opened or reloaded.
