# App Store submission

What to enter in App Store Connect for the first review of No Whining, and what is left to do. Apple's rules were checked on December 24, 2026; App Store Connect is the authority if it disagrees. For Android, see [Google Play submission](play-store.md).

**Never commit event codes, group codes, keys, email addresses or names.** This repository is public. Put them only in App Store Connect and Cloudflare.

## Before you submit

1. **Ask the organizer, in writing**, to allow the trail map and the name "Winter Romp" in the app and its listing. The build holds no map: attendees [download it](map-pack.md) after sign-in. Until permission is granted, do not publish the real map to the server, or show it in screenshots or a public video. Without permission for the name, take it out of the subtitle, description, keywords and the app's own text.
2. Accept the agreements in App Store Connect.
3. Create the app record: platform iOS, bundle ID `me.winterromp.navigator`, primary language English (U.S.).
4. [Deploy the production server](#production) and check that all three pages load.
5. Build, test on a real iPhone and iPad through TestFlight (including background sharing and a push notification), then submit.
6. Choose **manual release**, so approval does not publish the app before you are ready.

## Listing

| Field              | Draft                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------- |
| Name               | No Whining                                                                              |
| Subtitle (30 max)  | Trail map and group finder                                                              |
| Category           | Navigation; secondary Travel                                                            |
| Price              | Free                                                                                    |
| Keywords (100 max) | `offroad,4x4,trail,map,offline,group,convoy,gps,truck,overland,terrain,gpx,winter,romp` |
| Privacy Policy URL | `https://nowhining.me/privacy`                                                          |
| Support URL        | `https://nowhining.me/support`                                                          |
| Terms              | `https://nowhining.me/terms` (link it in the description)                               |
| Copyright          | The year and your legal name, entered there only                                        |

Content rights: the app shows third-party content (the trail map, USDA and USGS data). Answer that you have the rights only once the organizer has granted permission.

### Promotional text

> Trail map, one-way directions and your group, even with no signal.

### Description

> No Whining is a trail companion for the Winter Romp off-road event.
>
> THE MAP
> Trails, places, terrain and aerial photos, stored on your device so they work with no signal. One-way directions are shown only where they are settled.
>
> YOUR GROUP
> Join with a QR code, a link or a code, and see each other on the map. Sharing is off until you turn it on, and turns itself off. Every position shows how old it is.
>
> DRIVING VIEW
> For a mounted phone or tablet: the trail you are on, the next junction and one-way warnings. To try it from home, turn on Demo mode in Map settings.
>
> TRAIL REPORTS
> Say what an obstacle is like right now, with a note or photo. Reports save without signal and send later.
>
> ALSO
> Announcements from the organizers, and track recording with GPX export.
>
> The trail map, groups and news need an account and the event code that organizers give to registered attendees. Once downloaded, the map works with no signal.
>
> The map and reports can be wrong. Obey signs and organizers, and do not operate the screen while driving.
>
> Terms of use: `https://nowhining.me/terms`

## Review notes

Paste into **App Review Information > Notes**, filling in the placeholders. Turn on "Sign-in required" and enter `REVIEW_EMAIL` as the user name and `REVIEW_CODE` as the password: see [A way in for app reviewers](accounts.md#a-way-in-for-app-reviewers).

> No Whining is a trail map for attendees of an off-road event. There are no purchases.
>
> SIGN IN: News tab > the person at the top right > Sign in. Enter `<review address>` under "Or use your email", tap "Email me a code", and type `<review code>`. No email is sent to this address; that code always works for it. To delete the account: the same screen > Delete account.
>
> EVENT CODE: `<event code>` (enter it on the Group or News tab)
> DEMO GROUP CODE: `<group code>` (Group tab, after entering the event code)
>
> Aerial photos and terrain work without an account or a code. The trail map, groups, news and sending reports need both, because the map is the event's own and the rest shows where people are. To get the map: Map tab > "Get the trail map", sign in, then enter the event code.
>
> PRACTICE DRIVE (works anywhere): on the Map tab, tap the layers button, then "Map settings", and turn on "Demo mode" under Developer. Go back, tap a trail, then "Practice". It drives a made-up truck, clearly marked, so you do not need to be at the event.
>
> BACKGROUND LOCATION: used only after the user turns on group sharing or starts recording a track. Trucks drive for hours with the screen locked or another app open, and the group must still see them (or the track must keep recording). iOS shows its location indicator. Sharing turns itself off after 10 hours. Recorded tracks stay on the device.
>
> USER CONTENT: users agree to the terms before posting. Slurs and strong profanity in names, tags and notes are refused. To flag or block, open a report on the map, then "Flag this report" or "Block whoever posted this". To report a group name: Group tab > "Groups on the map" > "Report and hide". A group's leader can remove members. Organizers review what is reported, within 24 hours during the event.
>
> ORGANIZER TOOLS (News tab > Organizer tools) are for the few people running the event and need a key. `<key, or: see the demo video>`
>
> DEMO VIDEO: `<link>`

About the organizer key: it can send a notification to every phone and add administrators. If you give it to Apple, set `ADMIN_TOKEN` to a temporary value for the review, and change it afterward.

### Keep the demo alive

Review can take days, and the demo data expires:

- A group is deleted about 5 days after it starts, or when its last member leaves. Keep a spare device in the demo group, and if review runs long, make a new group and update the notes.
- A published group shows on the map only while a truck shared in the last 15 minutes, and sharing stops after 10 hours. Without one, "Groups on the map" is empty, so show it in the video.
- Post a harmless trail report from a second device, so there is something to flag or block. Reports are deleted after 14 days.
- Keep `SIMULATION` off. The production server never runs simulations.

## Demo video

Record on a real device, with made-up names, away from anything that identifies you. Share it by a private link.

1. Launch, then the photo map without signing in.
2. Choose "Get the trail map", sign in and enter the event code, and show the trails arriving. Start a group, agreeing to the terms.
3. A second device joins with the QR code; both see each other.
4. Turn on sharing, allow location, lock the screen, move, and show the second device updating with the position's age.
5. Turn sharing off; the position disappears.
6. Turn on Demo mode in Map settings, then a practice drive, including a one-way warning.
7. Post a report with a photo. On the other device, flag it, then block its author.
8. Publish the group, then report and hide it from the other device.
9. As leader, remove a member.
10. Organizer tools: unlock, review the flagged report and group, remove them, send an announcement and show the notification arriving.
11. Leave the group and delete a report.

## App Privacy answers

These match `ios.privacyManifests` in `apps/mobile/app.json`. Change both together.

Do you collect data? **Yes.** Used for tracking? **No**, for every type. Purpose for every type: **App Functionality**.

| Data type                       | What it is                                                  | Linked to the user |
| ------------------------------- | ----------------------------------------------------------- | ------------------ |
| Location > Precise Location     | Shared positions, and where a report was made               | Yes                |
| Contact Info > Name             | The name a person types for their group                     | Yes                |
| User Content > Photos or Videos | Photos in trail reports                                     | Yes                |
| User Content > Other            | Group names and tags, truck descriptions, notes, spot names | Yes                |
| Contact Info > Email Address    | The address of the account                                  | Yes                |
| Identifiers > User ID           | The account's id, and Apple's, Google's or Facebook's       | Yes                |
| Identifiers > Device ID         | Notification token, and the app's random reporting key      | Yes                |

Not collected: contacts, browsing or search history, purchases, financial or health data, usage data, diagnostics. Recorded tracks and driving history stay on the device.

The account can be deleted in the app (Account > Delete account) and at `https://api.nowhining.me/account`.

## Age rating

| Question                                                               | Answer    |
| ---------------------------------------------------------------------- | --------- |
| User-Generated Content                                                 | Yes       |
| Shared Location                                                        | Yes       |
| Parental Controls, Age Assurance                                       | No        |
| Unrestricted Web Access, Social Media, Messaging and Chat, Advertising | No        |
| Profanity, horror, alcohol or drugs, dating, mature themes             | None      |
| Medical or health topics                                               | None      |
| Sexual content or nudity, violence, weapons                            | None      |
| Gambling, simulated gambling, contests, loot boxes                     | None / No |

Accept the rating App Store Connect calculates; these answers should give 4+.

## Screenshots

PNG or JPEG without transparency, up to 10 for each size. **Use made-up names, trucks and group codes only**, and no real map until permission is granted (run `npm run map:publish -- test --sample`, which replaces the map on the test server with the made-up one; publish the real one again afterwards).

| Device           | Size (portrait) |
| ---------------- | --------------- |
| iPhone, 6.3 inch | 1206 x 2622     |
| iPad, 13 inch    | 2064 x 2752     |

Apple's page also says 6.5 inch screenshots are required when 6.9 inch ones are not provided. If App Store Connect asks, add a 6.9 inch set (1320 x 2868).

Suggested: map, group on the map, driving view in a practice drive (turn on Demo mode first), a trail report, news.

## Export compliance

The app uses only standard encryption (HTTPS and the system's hashing and random numbers). `ITSAppUsesNonExemptEncryption` is already `false` in `app.json`, so uploads do not ask.

## Availability

**EU trader status** must be declared even if you do not distribute in the EU.

- **Trader:** your address, phone and email appear on the product page, and need verification.
- **Not a trader:** nothing is shown. Choose this only if you are not acting for a business or trade.
- **United States only:** limit availability to the US. You still declare a status.

**Unlisted distribution (optional).** The app is reachable only by link, not by search, which suits one event. Submit it to App Review first, say in the review notes that it is meant to be unlisted, then [request it](https://developer.apple.com/contact/request/unlisted-app/). Anyone with the link can still install it, so it does not make the map private.

## Production

From `apps/api`, following [Deploying](../README.md#deploying):

1. `npx wrangler d1 create winter-romp`, and put the id it prints in `database_id` in `wrangler.jsonc` (it is all zeros now).
2. Turn on R2, `npx wrangler queues create winter-romp-push`.
3. Set secrets with `npx wrangler secret put <NAME>`:

   | Secret          | Value                                                         |
   | --------------- | ------------------------------------------------------------- |
   | `EVENT_CODE`    | What attendees type                                           |
   | `ADMIN_TOKEN`   | A long random value                                           |
   | `AUTH_SECRET`   | Another long random value                                     |
   | `SUPPORT_EMAIL` | An address you read, shown on the public pages                |
   | `APNS_KEY`      | The `.p8` file: `secret put APNS_KEY < AuthKey_XXXXXXXXXX.p8` |
   | `APNS_KEY_ID`   | The key's 10 characters                                       |
   | `APNS_TEAM_ID`  | Your team ID                                                  |

   Create the key in the Apple Developer site with the Apple Push Notifications service, for sandbox and production. Never commit it.

   Then set up [ways to sign in](accounts.md#signing-in). Offer Google or Facebook only together with Apple ([guideline 4.8](https://developer.apple.com/app-store/review/guidelines/)).

4. `npm run deploy`. It applies the database migrations.
5. Check `https://nowhining.me/privacy`, `/terms` and `/support`, with the contact address showing.

[Publish the map](map-pack.md#publishing-a-map), then build the app, from `apps/mobile`:

```bash
npx eas-cli@latest init
```

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_API_URL --value https://api.nowhining.me --visibility plaintext
```

```bash
npx eas-cli@latest build --platform ios --profile production
```

```bash
npx eas-cli@latest submit --platform ios --profile production
```

Do not import real registrations before the organizer agrees.

During the event, check reported content at least daily, and read the support address.
