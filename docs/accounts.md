# Accounts

People sign in with their email address, and the API matches them to their registration for the event. Access to the map can later be limited to registered attendees. **For now it is open to everyone, and signing in is optional.**

**Sign-in is switched off in the app** (`SIGN_IN_ENABLED` in `model/features.ts`), so the first App Store version does not need a way in for reviewers or the registration list. Set `EXPO_PUBLIC_SIGN_IN=on` to work on it. Do not set access to `registered` while it is off.

The API and the app screens are built. A deployed API needs [an email service](#setting-up-resend) before anyone can sign in. See [What is left](#what-is-left).

## What a registration is

From the [2026 form](https://winterromp.me/registration/), read in December 2026:

- One entry is **one vehicle**: plate, year, model and color, with one registrant (name, address, phone, email).
- It has a party size, but no names or addresses for anyone else in the party. The page also says the form "must be completed for ALL persons in your party ages 11+", so some passengers may have an entry of their own. We cannot tell which is usual until we see real data.
- The registrant can sponsor someone who brings another make of vehicle, giving that person's name and phone but no email.
- It takes no payment, so there is no payment status to import.
- It looks like a Gravity Forms form, which can export its entries as CSV.

So an email address does not identify one person or one vehicle. Someone may register two trucks, and a family may share one entry. The link between people and registrations is many-to-many.

## Signing in

| Way                | For                                                             | Against                                                                         |
| ------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Code by email**  | Proves the very address we match on. Same on iPhone and Android | Needs an email service, and signal to receive the code                          |
| Link by email      | One tap                                                         | Opens on whichever device reads the mail, and mail scanners can use it up       |
| Sign in with Apple | One tap on an iPhone                                            | "Hide My Email" gives a private relay address, which matches no registration    |
| Google             | One tap on Android                                              | Often a different address from the registration, and Apple's rule below applies |

**Decided: a code by email first, with Apple and Google added later** so that signing in is one tap. The database already has room for them:

- `emails` holds every address a person has proven is theirs, so one account can have several.
- `identities` will hold Apple's and Google's permanent id for the person, which stays the same if their address changes.

When adding them:

- **Offer both together.** [Apple's guideline 4.8](https://developer.apple.com/app-store/review/guidelines/) asks an app that offers Google to also offer a privacy-friendly choice, such as Sign in with Apple. An app with only its own sign-in is exempt.
- **Let people add their registered address.** "Hide My Email" matches no registration, and neither does a different Google address. They confirm the address they registered with by code, and it joins the same account. Otherwise they ask to join.
- **Only trust an address the provider says is verified** before adding it to `emails`.
- Apple requires revoking its token when someone deletes their account, so that token must be stored too.

### How a code works

1. `POST /sign-in` with an address returns a random request id, and emails a six-digit code.
2. `POST /sign-in/verify` with that id and the code returns a session token.

- A code works once, for 10 minutes, for five guesses, and only with the request id from the same device. Someone else asking for a code cannot cancel yours.
- An address can get five codes an hour, and each network 10 requests a minute. Someone could use up another person's five, which blocks new sign-ins to that address for up to an hour. That is one more reason nothing important waits for a sign-in.
- Only hashes of codes, request ids and session tokens are stored. The code's hash includes the request id, so a leaked database does not reveal a six-digit code.
- The answer is the same for every address. Whether it is registered shows only after its owner signs in.
- A session ends after 180 days without use.

### Sending email

The API can send with either service. Whichever is configured is used; Resend wins if both are. Checked in December 2026:

|          | [Resend](https://resend.com/pricing)                      | [Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/pricing/) |
| -------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Cost     | Free                                                      | Workers Paid plan, $5 a month                                                                 |
| Included | 3,000 a month, **100 a day**                              | 3,000 a month, then $0.35 per 1,000. A daily limit that starts low                            |
| Domain   | Any domain you can add DNS records to; 3 on the free plan | Must use Cloudflare DNS                                                                       |
| Set up   | `RESEND_API_KEY` and `EMAIL_FROM` secrets                 | `"send_email": [{ "name": "EMAIL" }]` in `wrangler.jsonc`, and an `EMAIL_FROM` secret         |

**Decided: Resend.** Its limit of 100 a day covers everything sent from the same Resend account, so ask people to sign in over the weeks before the event, not on the morning.

See [Setting up Resend](#setting-up-resend). Until that is done, `POST /sign-in` answers 503 and everything else works. On a computer, `npm run dev` prints each email, with its code, instead of sending it. Sending is one small file, `src/accounts/email.ts`.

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

| Table             | Holds                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------- |
| `users`           | When they joined, and when they last used the app                                     |
| `emails`          | Verified addresses, and whose they are                                                |
| `identities`      | Apple and Google sign-ins. Empty until those are built                                |
| `sessions`        | Hash of each session token, and its user                                              |
| `sign_in_codes`   | Codes waiting to be used                                                              |
| `registrations`   | Year, the form's entry id, email, name, vehicle and party size                        |
| `links`           | Users linked to a registration by an administrator                                    |
| `access_requests` | One per user and year: name, message, and whether it is pending, approved or declined |
| `administrators`  | Email addresses                                                                       |
| `settings`        | Whether access is open                                                                |
| `devices.session` | Whose phone it is, so administrators can be notified                                  |

**An email match is worked out, not stored.** A user has every registration under any of their addresses, plus those in `links`. A corrected address in the next import takes effect at once, and links made by hand survive it.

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

## Administrators

The holder of the organizer key adds administrators by email address. They become one when they sign in with it, so nobody has to share a key.

- Requests and registrations open only to an administrator's own session, not to the key.
- The key alone can choose administrators and the access setting. **So anyone with the key could make themselves an administrator.** Give it to as few people as possible, and change it once administrators can sign in.

## Fitting in with today's access

| Today                      | Now                                     | Later                                               |
| -------------------------- | --------------------------------------- | --------------------------------------------------- |
| Shared event code          | Unchanged                               | A session can replace it once most people sign in   |
| Anonymous group membership | Unchanged                               | Stays. A group does not need to know who someone is |
| Shared organizer key       | Also accepts an administrator's session | Kept only to choose administrators and set access   |

Every existing endpoint works as before for installed versions, which never learn that accounts exist. Remove the event code only after the versions that need it are gone.

## Limiting access

The setting lives on the server: `open` or `registered`. It starts as `open`. `GET /access` tells an app the setting and whether this person has access. A person has access if the setting is open, they have a registration for the year, their request was approved, or they are an administrator.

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
- While access is open, nothing waits for a sign-in.

## Personal data

| Data                                           | Who sees it                         | Deleted                                                              |
| ---------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| Email addresses                                | The person, administrators          | With the account, or after 18 months without use                     |
| Administrator's email address                  | Holders of the organizer key        | When they are removed, or with their account                         |
| Registration: email, name, vehicle, party size | People linked to it, administrators | July 1 after the event                                               |
| Request to join: name and message              | The person, administrators          | July 1 after the event, or with the account                          |
| Session and device                             | Nobody                              | At sign-out (the device stays, for announcements), or after 180 days |
| Sign-in code                                   | Nobody                              | Within a day or so of asking                                         |

People linked to a registration see its name, vehicle and party size, but not its email address. A daily job does the timed deletions. Cloudflare's database backups keep deleted rows for 7 more days, or 30 on the paid plan.

**Deleting an account** happens in the app and takes effect at once, as [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app) and [Google](https://support.google.com/googleplay/android-developer/answer/13327111) require. It removes the user, sessions, links, request, codes and any administrator role. The organizer's registration entry stays until July 1, and the app must say so. Google also requires a web page where people can ask for deletion.

Accounts are not connected to groups, positions or [trail reports](reports.md), so signing in does not let anyone see where a person has been.

## Endpoints

All under `/v1`. "Session" and "Administrator" mean `Authorization: Bearer <session token>`.

| Request                                                | From          | Does                                               |
| ------------------------------------------------------ | ------------- | -------------------------------------------------- |
| `POST /sign-in`                                        | Anyone        | Emails a code                                      |
| `POST /sign-in/verify`                                 | Anyone        | Trades the code for a session token                |
| `GET /access`                                          | Anyone        | The setting, and whether the caller has access     |
| `GET /account`                                         | Session       | Email, registrations and request                   |
| `DELETE /account`                                      | Session       | Deletes the account                                |
| `DELETE /account/session`                              | Session       | Signs out                                          |
| `PUT /account/device`                                  | Session       | Says this phone is theirs                          |
| `PUT /account/access-request`                          | Session       | Asks to join, or edits a pending request           |
| `GET /admin/access-requests`                           | Administrator | This year's requests                               |
| `POST /admin/access-requests/:userId/approve`          | Administrator | Approves, and links a registration if one is given |
| `POST /admin/access-requests/:userId/decline`          | Administrator | Declines                                           |
| `GET /admin/registrations`                             | Administrator | This year's registrations, and who is linked       |
| `POST /admin/registrations/import`                     | Administrator | Imports, or previews with `dryRun`                 |
| `PUT`, `DELETE /admin/registrations/:id/links/:userId` | Administrator | Links or unlinks by hand                           |
| `GET`, `POST /admin/administrators`                    | Organizer key | Lists or adds administrators                       |
| `DELETE /admin/administrators/:id`                     | Organizer key | Removes one                                        |
| `PUT /admin/access`                                    | Organizer key | Sets `open` or `registered`                        |

Email addresses and names stay out of URLs, which end up in logs.

## What is left

1. **Decide** who the administrators are.
2. **[Set up Resend](#setting-up-resend)**, then [add the first administrator](#adding-the-first-administrator).
3. **Agree with the organizer** on sharing registrations and telling attendees.
4. **Before publishing**: a web page for deletion requests, a privacy policy, and a way in for app reviewers, who cannot receive our codes.
5. **Later**: Apple and Google.
