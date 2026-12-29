# Web map

The map in a browser: flat and 3D, terrain and aerial photos, trail details and each year's map. It only shows the map. Groups, locations, news, reports and offline use stay in the phone app.

It is served at `map.nowhining.me`, and the test copy at `map-test.nowhining.me`. It is `apps/web`, built with Vite and `maplibre-gl`. It imports the phone app's models, map style, 3D engine and bundled files, so a map change reaches both.

## How it is put together

[TanStack Router](https://tanstack.com/router) with a file per view in `src/routes`. `routeTree.gen.ts` is written by its Vite plugin: commit it, and don't edit it.

| Address            | Shows              |
| ------------------ | ------------------ |
| `/`                | The map            |
| `/layers`          | What the map draws |
| `/trails/:trailId` | One trail          |
| `/history/:year`   | That year's map    |

`?view=3d` draws the hills on any of them.

Each view, the map engine, React and the trail data are separate chunks. Loading uses React Suspense: views get a skeleton and the map gets a bouncing truck.

## Who can see it

The official map is private, so the site sits behind [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/). The Worker also checks the Access token on every file and serves nothing without one. A new site, or one with Access switched off, answers with an error instead of the map.

### Let members in

Off by default. With it on, registered attendees, people whose request was approved, and administrators can also sign in with their [account](accounts.md) instead of Cloudflare Access. Having an account is not enough, even while the app is open to everyone. **Wait for the organizer's permission**, as for any other way of sharing the map.

1. In `apps/web/wrangler.jsonc`, add the variable `"MEMBERS": "on"` and a service binding named `API` to the API's Worker, such as `"services": [{ "binding": "API", "service": "winter-romp-api-test" }]`.
2. Turn off Access for the Worker, or it asks first. The Worker then does all of the checking.
3. [Register the site's return addresses](accounts.md#setting-up-apple-google-and-facebook) with each provider.

The site passes `/account`, `/v1/auth` and the policy pages on to the API, and nothing else.

## Run it

```bash
npm run dev -w apps/web      # while editing
npm run preview -w apps/web  # the built site through the Worker, without Access
```

## Set up a site

These are for the test copy, `winter-romp-web-test`. For the real one, `winter-romp-web`, use `deploy` and `--env=""`.

1. Once per account, make the private bucket that holds the map, and upload it. Never make this bucket public.

   ```bash
   cd apps/web
   npx wrangler r2 bucket create winter-romp-map
   npm run map:push
   ```

2. Deploy: `npm run deploy:test`. The site says Access is not set up.
3. In the Cloudflare dashboard, open **Workers & Pages**, the Worker, then **Access**. Choose **Protect this Worker behind Access**, **All traffic**, and check that the application covers the `nowhining.me` address. Add a policy naming who may see the map. This needs Zero Trust turned on for the account.
4. Give the Worker the application's audience (AUD) tag and your team domain:

   ```bash
   npx wrangler secret put ACCESS_AUD --env test
   npx wrangler secret put ACCESS_TEAM_DOMAIN --env test   # https://<team>.cloudflareaccess.com
   ```

## Deploy from GitHub

Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the same two the API uses) to the `staging` environment for the test copy, and to `production` for the real one. The token needs edit access to Workers Scripts and Workers R2 Storage, and Workers Routes on the `nowhining.me` zone. Then set the variable `DEPLOY_TEST_WEB` or `DEPLOY_WEB` to `true`.

After that, merging to `main` checks, builds and deploys. The Access secrets stay on the Worker, so GitHub never needs them.

## Update the map

After [updating the trail map](../README.md#update-the-trail-map), run `npm run map:push -w apps/web`, then run **Deploy web map** from the Actions tab. CI builds from the bucket, not from your computer.
