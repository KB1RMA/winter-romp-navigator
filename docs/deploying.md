# Deploying

## Addresses

| Address                    | What                                  | Worker                 |
| -------------------------- | ------------------------------------- | ---------------------- |
| `nowhining.me` (and `www`) | Landing page, privacy, terms, support | `winter-romp-site`     |
| `api.nowhining.me`         | API, and the account page             | `winter-romp-api`      |
| `api-test.nowhining.me`    | Test API                              | `winter-romp-api-test` |
| `map.nowhining.me`         | Web map                               | `winter-romp-web`      |
| `map-test.nowhining.me`    | Test web map                          | `winter-romp-web-test` |

Each is a custom domain in that Worker's `wrangler.jsonc`, so deploying creates its DNS record and certificate. The `workers.dev` addresses are off.

## Website (Cloudflare)

`apps/site` is the landing page and the pages the store listings link to: see [site.md](site.md). From there, run `npm run deploy`, then `npx wrangler secret put SUPPORT_EMAIL` for the contact address they show. To deploy from GitHub, add the same two Cloudflare secrets as for the API, and set the repository variable `DEPLOY_SITE` to `true`. A [services release](releases.md) then deploys it. The first time, deploy it before the API, which sends `/privacy`, `/terms` and `/support` there.

## API (Cloudflare)

Once, from `apps/api`:

1. `npx wrangler d1 create winter-romp`, then put the id it prints in `wrangler.jsonc`.
2. Turn on R2 in the Cloudflare dashboard (see [Setting up photos](reports.md#setting-up-photos)), run `npx wrangler queues create winter-romp-push`, then `npm run deploy`. It creates the photo bucket if it is missing, applies the migrations and deploys.
3. Set the secrets `AUTH_SECRET`, a long random value such as from `openssl rand -base64 32`, and `ADMIN_EMAILS`, the addresses of the first [administrators](accounts.md#roles), with `npx wrangler secret put <NAME>`.
4. In GitHub, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the `production` environment, and the repository variable `DEPLOY_API` set to `true`. `staging` deploys only from `main`, and `production` only from `main` and `services-v*` tags. Neither has reviewers: merging the [release pull request](releases.md) is the approval.

After that, a [services release](releases.md) deploys the API. The Cloudflare token needs edit access to Workers Scripts, D1, Queues and Workers R2 Storage. Without the last one, the deployment stops before it changes anything and says so. For the custom domains, it also needs Workers Routes edit access on the `nowhining.me` zone.

## Web map

The map, news, reports, groups and moderation also run in a browser, for people who have been let in. See [web.md](web.md).

## Test backend

A hosted copy with its own data, for trying the app on real devices. Put `AUTH_SECRET` and `ADMIN_EMAILS` in `apps/api/.dev.vars.test` (ignored by git), then run `npm run deploy:test -w apps/api`. Build the app with `EXPO_PUBLIC_API_URL` set to `https://api-test.nowhining.me`.

To deploy it automatically too, set the GitHub variable `DEPLOY_TEST_API` to `true`. Add the same two Cloudflare secrets to the `staging` environment, which is what GitHub calls this copy. Either one can be on without the other. After that, merging API changes to `main` updates the test backend. Those three stay on the Worker, so GitHub never needs them; run `npm run deploy:test -w apps/api` again to change them.

## Signing in

Groups, news and reports need an account, so set up at least one way to sign in: [codes by email](accounts.md#setting-up-resend), or [Apple, Google and Facebook](accounts.md#setting-up-apple-google-and-facebook). To try it all without any of them, see [Testing](accounts.md#testing).

## Push notifications

The Worker sends straight to Apple and Google. Each is optional; without its secrets, those devices are skipped. Set the secrets from `apps/api`.

**iPhone and iPad** need a paid Apple Developer account:

1. Create a key for the Apple Push Notifications service, for both sandbox and production, and download the `.p8` file.
2. `npx wrangler secret put APNS_KEY < AuthKey_XXXXXXXXXX.p8`
3. `npx wrangler secret put APNS_KEY_ID` (the key's 10 characters) and `npx wrangler secret put APNS_TEAM_ID`.

**Android** needs a free Firebase project, used only for delivery:

1. Add an Android app named `me.nowhining.navigator` and download `google-services.json` to `apps/mobile`. Git ignores it, and `app.config.js` picks it up. A production Android build on EAS fails without it.
2. Create a service account key, then `npx wrangler secret put FCM_SERVICE_ACCOUNT < service-account.json`.

Never commit the `.p8` or service account files. Cloudflare's local runtime can't reach Apple, so test real iPhone notifications from a deployed Worker.

## Apps (Expo EAS)

Builds hold no trail map, so any computer can make them. [Publish the map](map-pack.md#publishing-a-map) to the server they use.

```bash
npx eas-cli@latest init
npx eas-cli@latest build --profile preview
```

Set `EXPO_PUBLIC_API_URL` as an EAS environment variable first.

## Android APK (GitHub release)

For people who install the app without a store, merging the app's release pull request publishes a signed APK as a GitHub release. See [releases](releases.md), and [sideloading](sideload.md) for its signing key.
