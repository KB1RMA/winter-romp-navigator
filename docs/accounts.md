# Accounts

People sign in with Apple, Google, Facebook, a code by email, or a passkey they added after one of those. The API matches them to their registration for the event by email address. **Groups, news and reports need a sign-in. The trail map in the app does not**, and access can later be limited to registered attendees.

The API, the app and the web map are built. A deployed API needs `AUTH_SECRET` and at least one way to sign in: until then, nobody can start or join a group. See [What is left](#what-is-left).

## What a registration is

From the [2026 form](https://winterromp.me/registration/), read in December 2026:

- One entry is **one vehicle**: plate, year, model and color, with one registrant (name, address, phone, email).
- It has a party size, but no names or addresses for anyone else in the party. The page also says the form "must be completed for ALL persons in your party ages 11+", so some passengers may have an entry of their own. We cannot tell which is usual until we see real data.
- The registrant can sponsor someone who brings another make of vehicle, giving that person's name and phone but no email.
- It takes no payment, so there is no payment status to import.
- It looks like a Gravity Forms form, which can export its entries as CSV.

So an email address does not identify one person or one vehicle. Someone may register two trucks, and a family may share one entry. The link between people and registrations is many-to-many.

## Signing in

[Better Auth](https://better-auth.com) does all of it: codes, OAuth, sessions, cookies and their encryption. It is open source and widely used, has a plugin for Expo, and runs in the Worker on our own D1 database, so no other company holds the accounts. Our code decides only which of its endpoints are open, what it keeps, and what an account may see.

**Update it promptly.** Its [November 2026 release](https://vercel.com/kb/bulletin/better-auth-november-2026-security-release) fixed 12 security problems, one of them in the Expo plugin. Those are fixed in the version used here.

| Way           | An address counts as proven when                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Code by email | The code was typed                                                                                                                 |
| Apple         | Apple says it is verified. "Hide My Email" gives a relay address, which matches no registration                                    |
| Google        | Google says it is verified **and** runs it: Gmail, or an organization on Google. For others it only knows that it was checked once |
| Facebook      | Never. Facebook does not say whether an address was confirmed, so we do not ask for it                                             |
| Passkey       | It proves no address. It signs in to the account it was added to                                                                   |

Registrations and administrators are found by address, so only a proven one counts. Without one, the account works, and the person can add the address they registered with. They prove it with a code. They can also connect more ways to sign in. The last one can be disconnected only if there is an address that gets our codes, and an Apple relay address does not count as one.

Two ways to sign in become one account only when both prove the same address, or when someone connects them on purpose. Before that, a page names the account, because anyone could send their own link to someone else.

### Rules the code keeps

- **Only listed endpoints of the library are open** (`src/accounts/sign-in.ts`), and only the fields we check get through.
- A code is six digits, works once, for 10 minutes and five guesses, and is stored encrypted. An address gets five an hour, and a network asks for 10 a minute. The answer is the same for every address.
- The endpoints that sign someone in take only JSON, which a form on another website cannot send.
- The app's browser is passed on only to a sign-in the app itself started. It gets no session of its own.
- **A passkey is added only by someone already signed in**, and needs a face, fingerprint or screen lock each time. The server keeps its public key. It does not count as the one way in that has to stay, because it can be lost with the device.
- A session ends after 180 days without use. The app keeps it in the device's secure storage and sends it in a header. Browsers keep it in a cookie that scripts cannot read.
- Names, pictures, IP addresses and the providers' tokens are not kept. The exception is Apple's refresh token, encrypted, because Apple wants it revoked when an account is deleted.
- **`AUTH_SECRET` signs sessions and encrypts codes.** The API refuses to sign anyone in when it is missing or short. Changing it signs everyone out.
- Every endpoint outside a short list needs a session, a group's own token or the organizer key. `test/endpoints.test.ts` reads the list of routes, so a new one that is open to strangers fails the tests.

### Known limits

- **A new code replaces the last one.** Someone who knows an address can ask for codes to it, which cancels the one its owner is typing, and can use up its five an hour. It never lets them in. The other ways to sign in still work.
- **Android can let another app claim `romp://` links.** The browser returns to the app through one, with the session in it, as the library's plugin does. An app made to steal it would have to be installed on the same phone. Verified links on a real domain (App Links and Universal Links) would close this.
- The ID token from Apple or Google comes straight from them over HTTPS, in exchange for a one-time code. The library reads it without also checking its signature, which [OpenID Connect allows](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation) in that case. Tokens from anywhere else are refused.

### Passkeys

On iPhone and iPad this is Face ID, Touch ID or the passcode; on Android, the fingerprint, face or screen lock through Credential Manager. The same [WebAuthn](https://www.w3.org/TR/webauthn-3/) standard and server code serve both, using [Better Auth's plugin](https://better-auth.com/docs/plugins/passkey). The website does not offer them.

People sign in another way once, then choose **Add a passkey** on their Account screen. A passkey syncs through iCloud Keychain or the Android password manager, so it usually works on their other devices. They can remove it there too.

**A passkey belongs to a domain: the API's**, `api.nowhining.me`. Apple and Google each check that the domain and the app name each other. So a passkey made on the test backend does not work on the real one, and **moving the API to another domain ends every passkey**.

| To turn them on | Set on the server                                     | And                                                                                      |
| --------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| iOS             | `APPLE_TEAM_ID`, already set if Sign in with Apple is | Build with `EXPO_PUBLIC_API_URL` set to that server, and sign with a paid developer team |
| Android         | `ANDROID_CERT_SHA256`                                 | Nothing                                                                                  |

- The server then answers `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, which must be reachable without a sign-in. The app's identifier in both is `APNS_TOPIC`.
- **iOS:** `app.config.js` adds the Associated Domains entitlement for the API's domain, and the identifier needs that capability (automatic signing and EAS add it). A free developer team cannot sign for it: build with `ROMP_NO_PASSKEYS=1`, and the app does not offer passkeys. Apple's servers fetch the file and cache it, so install the app after the server answers.
- **Android:** `ANDROID_CERT_SHA256` is the SHA-256 fingerprint of each certificate the app is signed with, separated by commas. For the Play Store, take the **app signing key** from **Play Console > Setup > App signing**, not only the upload key. For a build from your own computer, `./gradlew signingReport` in `apps/mobile/android` prints it. From `apps/api`: `npx wrangler secret put ANDROID_CERT_SHA256`.

The address for app reviewers cannot add a passkey, connect another way to sign in or change its email, so changing the review code shuts out whoever had it.

### Setting up Apple, Google and Facebook

Each button appears once all of its secrets are set. Set them from `apps/api` with `npx wrangler secret put <NAME>`, adding `--env test` for the test backend. **None of them may be committed.** `<API address>` is `https://api.nowhining.me`, or `https://api-test.nowhining.me` for the test backend.

| Provider                                                           | Return address to register                           | Secrets                                                          |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------------------------------- |
| [Apple](https://developer.apple.com/account/resources/identifiers) | `https://api.nowhining.me/v1/auth/callback/apple`    | `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_KEY` |
| [Google](https://console.cloud.google.com/auth/clients)            | `https://api.nowhining.me/v1/auth/callback/google`   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                       |
| [Facebook](https://developers.facebook.com/apps)                   | `https://api.nowhining.me/v1/auth/callback/facebook` | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`                         |

- **Apple:** turn on Sign in with Apple for the app's identifier, then make a **Services ID** that belongs to it, with the API's domain and return address. `APPLE_SERVICE_ID` is that ID, not the app's bundle identifier: iPhone, Android and the web all go through Apple's page. Make a key for Sign in with Apple, which is separate from the push key, and set it with `npx wrangler secret put APPLE_KEY < AuthKey_XXXXXXXXXX.p8`.
  For codes to reach people who chose "Hide My Email", also add the domain and address in `EMAIL_FROM` under **Sign in with Apple for Email Communication** ([Apple's steps](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service)). Without it Apple drops those emails, and they can sign in only with Apple.
- **Google:** make an OAuth client of type **Web application**, for the phone apps too. The only scopes are `openid` and `email`. Publish the consent screen, or only listed testers can sign in.
- **Facebook:** add Facebook Login. Only `public_profile` is used. Before the app can go live, Facebook wants a privacy policy (`https://nowhining.me/privacy`) and a data deletion address (`https://api.nowhining.me/account`).
- **If the web map lets members in** (see [web.md](web.md#let-members-in)), register the same three addresses on its domain too.

[Apple's guideline 4.8](https://developer.apple.com/app-store/review/guidelines/) asks an app that offers Google or Facebook to also offer a private choice such as Sign in with Apple. **Do not set up either without Apple's.**

### A way in for app reviewers

Apple's and Google's reviewers cannot read our email. Set the secrets `REVIEW_EMAIL`, an address you made up for them, and `REVIEW_CODE`, six random digits. That address then signs in with that code, and nothing is emailed. It works for one address only, never for an administrator, and guesses are limited as for any code. If access is set to `registered`, also [import a registration](#importing-registrations) with that address. Approving a request is not enough: reviewers test deleting the account, which deletes the approval with it. Delete both secrets when no review is running.

### Sending email

The API can send with either service. Whichever is configured is used; Resend wins if both are. Checked in December 2026:

|          | [Resend](https://resend.com/pricing)                      | [Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/pricing/) |
| -------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Cost     | Free                                                      | Workers Paid plan, $5 a month                                                                 |
| Included | 3,000 a month, **100 a day**                              | 3,000 a month, then $0.35 per 1,000. A daily limit that starts low                            |
| Domain   | Any domain you can add DNS records to; 3 on the free plan | Must use Cloudflare DNS                                                                       |
| Set up   | `RESEND_API_KEY` and `EMAIL_FROM` secrets                 | `"send_email": [{ "name": "EMAIL" }]` in `wrangler.jsonc`, and an `EMAIL_FROM` secret         |

**Decided: Resend.** Its limit of 100 a day covers everything sent from the same Resend account, so ask people to sign in over the weeks before the event, not on the morning.

See [Setting up Resend](#setting-up-resend). Until that is done, asking for a code answers 503, and the app does not offer it. On a computer, `npm run dev` prints each email, with its code, instead of sending it. Sending is one small file, `src/accounts/email.ts`.

### Setting up Resend

Checked against [Resend's docs](https://resend.com/docs/add-a-domain) in December 2026. **The key and the sending address stay out of this repository, which is public.** Both are Worker secrets.

1. In Resend, open **Domains > Add Domain**. Resend advises a subdomain, such as `mail.example.com`, so that these emails do not affect the main domain's reputation. The free plan allows three domains.
2. Add the DNS records it shows (SPF and DKIM). If the domain is on Cloudflare, **Sign in to Cloudflare** adds them for you. Wait until the domain shows as verified. A [DMARC record](https://resend.com/docs/dashboard/domains/dmarc) is optional and helps codes stay out of spam.
3. Open **API keys > Create API Key**. Choose **Sending access** and restrict it to that domain. The key is shown once.
4. From `apps/api`, store both on the test backend. Each command asks for the value and hides what you paste:

   ```bash
   npx wrangler secret put RESEND_API_KEY --env test
   ```

   ```bash
   npx wrangler secret put EMAIL_FROM --env test
   ```

   `EMAIL_FROM` is only the address, such as `codes@mail.example.com`. It must be at the exact domain that was verified: an address at `example.com` does not work when only `mail.example.com` is verified. They take effect at once, and later deployments keep them. For the real event, use `--env=""` instead of `--env test`.

**To try it**, sign in with your own address, or ask for a code with one of [Resend's test addresses](https://resend.com/docs/dashboard/emails/send-test-emails). They count toward the daily limit.

| Address                 | Acts like                                |
| ----------------------- | ---------------------------------------- |
| `delivered@resend.dev`  | A delivered email                        |
| `bounced@resend.dev`    | An address that does not exist           |
| `complained@resend.dev` | Someone who marks the email as spam      |
| `suppressed@resend.dev` | An address Resend has stopped sending to |

Their codes can be read in Resend's dashboard, under **Emails**. So can everyone else's, so protect that login like the organizer key. Resend refuses invented addresses at `example.com`.

Before a domain is verified, Resend accepts `onboarding@resend.dev` as the sender, but only for emails to the address of the Resend account itself.

### Adding the first administrator

This needs the organizer key, without showing it or leaving it in the shell's history. `test` keeps it in `apps/api/.dev.vars.test`. From `apps/api`, with the API's address and yours filled in:

```bash
sed -n 's/^ADMIN_TOKEN=/Authorization: Bearer /p' .dev.vars.test | tr -d '"' | curl --fail-with-body -H @- -d '{"email":"you@example.com"}' https://example.com/v1/admin/administrators
```

For the real event, whose key is in no file, paste it when this waits. Nothing appears as you paste:

```bash
read -rs KEY && printf 'Authorization: Bearer %s' "$KEY" | curl --fail-with-body -H @- -d '{"email":"you@example.com"}' https://example.com/v1/admin/administrators; unset KEY
```

The answer repeats the address. That person becomes an administrator when they next sign in with it, or at once if they already have.

## Data

| Table                | Holds                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------- |
| `user`               | Address, whether it is proven, and when they last used the app                        |
| `account`            | Ways to sign in: the provider, and its permanent id for the person                    |
| `passkey`            | Each passkey: id, public key, when it was added, and what kind it is                  |
| `session`            | Each session, and its user                                                            |
| `verification`       | Codes, encrypted, and sign-ins under way                                              |
| `sent_codes`         | When codes were sent, by hashed address, to limit them                                |
| `registrations`      | Year, the form's entry id, email, name, vehicle and party size                        |
| `registration_links` | Users linked to a registration by an administrator                                    |
| `join_requests`      | One per user and year: name, message, and whether it is pending, approved or declined |
| `administrators`     | Email addresses                                                                       |
| `settings`           | Whether access is open                                                                |
| `devices.session_id` | Whose phone it is, so administrators can be notified                                  |

The first four, and `passkey`, belong to the library. `test/auth-schema.test.ts` fails when an update of it needs a migration. An address that is not proven is stored as a placeholder ending in `.invalid`, which matches nobody.

`users`, `emails`, `identities`, `sessions`, `sign_in_codes`, `links` and `access_requests` are from before, and stay only until no server runs the version that used them. The daily cleanup empties `users` and `sign_in_codes`, and with them the rest, so remove those two lines from `src/accounts/purge.ts` in the migration that drops them.

**An email match is worked out, not stored.** A user has every registration under their proven address, plus those in `registration_links`. A corrected address in the next import takes effect at once, and links made by hand survive it.

Addresses are compared without regard to case. Nothing else is guessed: treating `pat.lee@` and `patlee@` as the same person is right at Gmail and wrong elsewhere.

The event year changes on July 1. From then on, everything is about next February.

### Importing registrations

An administrator runs this on their own computer with a CSV export:

```bash
npm run registrations -w apps/api -- entries.csv --api https://example.com --email you@example.com
```

It signs in with an emailed code, shows what would change, asks, and then imports.

- **Only the entry id, email, name, vehicle and party size leave the computer.** Postal address, phone and plate are never sent.
- **It can be repeated.** Entries are matched by year and entry id, so a second run changes only what is different.
- Entries missing from the file are reported and kept. Add `--remove-missing` when the file is the complete list.
- It needs the form's entry id column. Without it, there is no safe way to tell a corrected entry from a new one.

**The organizer has not agreed to share this list.** Attendees gave their details for the event, not for this app, and [guideline 5.1.1](https://developer.apple.com/app-store/review/guidelines/) restricts building profiles from information people did not give the app. Before importing real entries, agree it with the organizer and have the form or its confirmation email say so.

### When nothing matches

Expected causes are another address, a typo, a passenger, or a sponsored driver. They ask to join, with a name and a short message. Administrators are notified and then:

- approve and link them to a registration,
- approve without one, for someone the organizer vouches for, or
- decline. Another request in the same year is refused, but an administrator can still approve the first.

**Push is the first way to notify, and email is the backup.** Push reaches an administrator who signed in on a phone with notifications on. If no administrator has one, each gets an email. Neither says who asked. Requests wait in the list either way.

## Roles

A role is a set of permissions, given to an email address. It applies when that person signs in with the address, so nobody has to share a key.

| Role          | Permissions                                           |
| ------------- | ----------------------------------------------------- |
| Administrator | `moderate`, `announce`, `people`, `roles`, `simulate` |
| Moderator     | `moderate`, `announce`                                |

The tables are `roles`, `permissions`, `role_permissions` and `role_members`. The code asks only about permissions, so another role is new rows in a migration.

The first administrators come from the secret `ADMIN_EMAILS`, a list with commas between addresses. **Keep it out of the repository, which is public.** Set it with `npx wrangler secret put ADMIN_EMAILS --env test`, or in `.dev.vars.test`. They cannot be removed in the site. Administrators give other people roles under **People** on the [website](web.md#moderation). The organizer key can also add administrators.

- Requests, registrations and roles open only to a person's own session, not to the key.
- Nobody can remove their own administrator role. Deleting your account does remove it: `ADMIN_EMAILS` or the organizer key can then add another.
- Any role opens the app and, where [members are let in](web.md#let-members-in), the website's map.
- The key alone can choose administrators and the access setting. **So anyone with the key could make themselves an administrator.** Give it to as few people as possible, and change it once administrators can sign in.

## Fitting in with today's access

| What                 | Now                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------- |
| Shared event code    | Still needed, along with a session, to start, find or join a group, for news and for reports |
| Being in a group     | The group's own token, as before. Nobody drops out of their group because a sign-in ended    |
| Shared organizer key | Also accepts an administrator's session                                                      |

**Versions of the app from before accounts lose groups, news and reports** when this server is deployed. They keep the map. None had been published.

## Limiting access

The setting lives on the server: `open` or `registered`. It starts as `open`. `GET /access` tells an app the setting and whether this person has access. A person has access if the setting is open, they have a registration for the year, their request was approved, or they have a role.

With `registered`:

| What                                  | Someone without access                                          | Enforced by |
| ------------------------------------- | --------------------------------------------------------------- | ----------- |
| The map and the rest of the app       | Sees a screen that asks them to sign in, on every route         | The app     |
| Published groups, starting or joining | Refused                                                         | The server  |
| Live positions                        | Refused, because only members of a group get them               | The server  |
| News                                  | Refused. Phones already set up for notifications still get them | The server  |
| A group they are already in           | **Keeps working**, positions included, until the group ends     | -           |

**This hides the map. It does not protect it.** The map stays built into the app, so there are no map downloads to run and pay for. Anyone who installs the app has the map file, and someone who takes the app apart can read it. If it ever has to be truly hidden, take it out of the app and the repository.

The lock is in one place, the app's root layout. It covers every route except those listed in `model/access.ts`, so a link such as `romp://history` does not get around it, and a new screen is hidden without having to remember it.

The server refuses with 403, never 401: installed versions take a 401 to mean the event code changed, and forget it. Versions from before accounts keep the map, and lose only groups and news.

Turn it on before the event rather than during it, so that people without access are not surprised on the trails.

## No signal

- The app remembers the last answer about access. No answer means "keep what you have", never "locked".
- If a session ends, the app keeps the map and asks the person to sign in again. Only signing out, or the server saying that a signed-in person has no access, hides it.
- The app never hides anything from someone who is in a group or recording a track.
- Reports made without a sign-in are saved, and sent after one.

## Personal data

| Data                                                                | Who sees it                                  | Deleted                                                                                |
| ------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Email address, and ids from Apple, Google and Facebook              | The person; administrators see the address   | With the account, or after 18 months without use                                       |
| A role holder's email address                                       | Administrators, holders of the organizer key | When the role is removed, or when they delete their account. Never for lack of use     |
| Registration: email, name, vehicle, party size                      | People linked to it, administrators          | July 1 after the event                                                                 |
| Request to join: name and message                                   | The person, administrators                   | July 1 after the event, or with the account                                            |
| Passkey's id and public key, when it was added, and what kind it is | The person sees when                         | When they remove it, or with the account                                               |
| Session and device                                                  | Nobody                                       | At sign-out (the device stays, for announcements), after 180 days, or with the account |
| Sign-in code                                                        | Nobody                                       | Within a day or so of asking                                                           |

People linked to a registration see its name, vehicle and party size, but not its email address. A daily job does the timed deletions. Cloudflare's database backups keep deleted rows for 7 more days, or 30 on the paid plan.

**Deleting an account** happens in the app and takes effect at once, as [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app) and [Google](https://support.google.com/googleplay/android-developer/answer/13327111) require. It removes the user, sessions and their phones' notification tokens, connections, passkeys, links, request, codes and any administrator role, and tells Apple and Facebook. The app first leaves the group, withdraws a request to join one, and takes back the reports made on that device. If any of that fails, the account stays and the person can try again, because reports cannot be deleted without one. The organizer's registration entry stays until July 1, and the app says so. The same can be done without the app at `https://api.nowhining.me/account`, which Google requires.

The server checks for a session before it accepts a report or lets someone join a group, but does not store who it was. Accounts stay unconnected to groups, positions and [trail reports](reports.md), so nobody can look up where a person has been.

## Endpoints

All under `/v1`. "Session" and "Administrator" mean `Authorization: Bearer <session token>`.

| Request                                                | From          | Does                                                                      |
| ------------------------------------------------------ | ------------- | ------------------------------------------------------------------------- |
| `GET /sign-in/options`                                 | Anyone        | The ways to sign in this server is set up for                             |
| `POST /auth/email-otp/send-verification-otp`           | Anyone        | Emails a code                                                             |
| `POST /auth/sign-in/email-otp`                         | Anyone        | Trades the code for a session                                             |
| `POST /auth/sign-in/social`                            | Anyone        | Starts a sign-in with a provider                                          |
| `GET /auth/expo-authorization-proxy`                   | Anyone        | Sends the app's browser on to the provider, for a sign-in the app started |
| `GET`, `POST /auth/callback/:provider`                 | Anyone        | Where the provider sends them back                                        |
| `GET /auth/passkey/generate-authenticate-options`      | Anyone        | Starts a sign-in with a passkey                                           |
| `POST /auth/passkey/verify-authentication`             | Anyone        | Trades the passkey's answer for a session                                 |
| `GET /auth/passkey/generate-register-options`          | Session       | Starts adding a passkey                                                   |
| `POST /auth/passkey/verify-registration`               | Session       | Saves it                                                                  |
| `DELETE /account/passkeys/:id`                         | Session       | Removes a passkey                                                         |
| `POST /auth/link-social`, `/auth/unlink-account`       | Session       | Connects or disconnects a provider                                        |
| `POST /auth/email-otp/request-email-change`            | Session       | Emails a code to a new address                                            |
| `POST /auth/email-otp/change-email`                    | Session       | Changes to that address                                                   |
| `GET /access`                                          | Anyone        | The setting, and whether the caller has access                            |
| `GET /account`                                         | Session       | Email, registrations and request                                          |
| `DELETE /account`                                      | Session       | Deletes the account                                                       |
| `DELETE /account/session`                              | Session       | Signs out                                                                 |
| `PUT /account/device`                                  | Session       | Says this phone is theirs                                                 |
| `PUT /account/access-request`                          | Session       | Asks to join, or edits a pending request                                  |
| `GET /admin/access-requests`                           | Administrator | This year's requests                                                      |
| `POST /admin/access-requests/:userId/approve`          | Administrator | Approves, and links a registration if one is given                        |
| `POST /admin/access-requests/:userId/decline`          | Administrator | Declines                                                                  |
| `GET /admin/roles`                                     | Administrator | Roles, and who has them                                                   |
| `POST`, `DELETE /admin/roles/members`                  | Administrator | Gives a role, or takes one away (`/:id`)                                  |
| `GET /admin/registrations`                             | Administrator | This year's registrations, and who is linked                              |
| `POST /admin/registrations/import`                     | Administrator | Imports, or previews with `dryRun`                                        |
| `PUT`, `DELETE /admin/registrations/:id/links/:userId` | Administrator | Links or unlinks by hand                                                  |
| `GET`, `POST /admin/administrators`                    | Organizer key | Lists or adds administrators                                              |
| `DELETE /admin/administrators/:id`                     | Organizer key | Removes one                                                               |
| `PUT /admin/access`                                    | Organizer key | Sets `open` or `registered`                                               |

`/account`, outside `/v1`, is the same for browsers: sign in, sign out and delete the account, without scripts. `/account/connect` is where the app's browser confirms which account a provider is being connected to.

Email addresses and names stay out of URLs, which end up in logs.

## Testing

Signing in is tested for real, against pretend providers, without a switch in the server that could let someone in.

- **Unit and API tests** (`npm test`) run the Worker with stand-ins for the providers' servers.
- **End-to-end tests** (`npm run test:e2e -w apps/api`) sign in through a browser as the app, the account page and the web map do.

`apps/api/e2e/worker.ts` is **a Worker of its own** that wraps the real one unchanged. It replaces what is outside: the three providers and the email service. The pretend providers check the one-time code, the return address and PKCE, and sign their tokens, so the real code has to get those right. It answers only on `localhost`, reaches nothing on the internet, and has no deploy command. `npm run check:bundle -w apps/api` builds both Workers as a deploy does, and fails if one contains a file from `e2e/` or `test/`, or a setting such as `LOG_EMAILS`. CI runs all of these, and every deployment runs the last.

To try the app against it, with people to sign in as and no credentials:

```bash
npm run e2e:server -w apps/api
```

```bash
EXPO_PUBLIC_API_URL=http://localhost:8788 npm run ios -w apps/mobile
```

The event code is `e2e-event`. Emails wait at `http://localhost:8788/e2e/emails?to=<address>`. Each start empties the database.

What this cannot show: that the providers' own settings are right, and how their real pages behave. Try each one by hand on the test backend after setting it up.

## What is left

1. **Set `AUTH_SECRET`** on each server, before deploying this version. Deployment stops before touching the database if it is missing: `openssl rand -base64 32 | npx wrangler secret put AUTH_SECRET`.
2. **[Set up Resend](#setting-up-resend)** and the [providers](#setting-up-apple-google-and-facebook), then try each on a real iPhone, a real Android phone and the web.
3. **Turn on [passkeys](#passkeys)**: settle the API's domain, set `ANDROID_CERT_SHA256`, and try them on a real iPhone and Android phone.
4. **Decide** who the administrators are, and [add the first one](#adding-the-first-administrator).
5. **Agree with the organizer** on sharing registrations and telling attendees.
6. **Before a store review**, [make a way in for reviewers](#a-way-in-for-app-reviewers).
