# Google Play submission

What to enter in Play Console for No Whining, and what is left to do. Google's rules were checked on December 24, 2026; Play Console is the authority if it disagrees.

The [App Store guide](app-store.md) has what both stores share: asking the organizer for permission, the description, the demo codes and how to keep them alive, the demo video, and deploying the production server. Its rule applies here too: **never commit event codes, group codes, keys, email addresses or names.**

## Start early

1. **Ask the organizer** as in [Before you submit](app-store.md#before-you-submit). Testers get the map with the app, so until permission is granted, test only with people who may see it.
2. **Open a developer account** (a one-time fee) and finish identity verification.
3. **Plan for the testing period.** A personal account created after November 13, 2023 cannot publish to everyone until a closed test has had at least **12 testers opted in for 14 days in a row**, and then Google approves a production access request (usually within 7 days). A tester who leaves and rejoins starts their 14 days again, so invite more than 12. Organization accounts are not covered by this rule.
4. **Create the app** in Play Console: name No Whining, app (not game), free, English (United States).

If the 14 days do not fit before the event, a closed test can itself be how attendees get the app: they join by an email list or Google Group and install from Play.

## Store listing

| Field                      | Draft                                                                     |
| -------------------------- | ------------------------------------------------------------------------- |
| App name                   | No Whining                                                                |
| Short description (80 max) | Offline trail map, one-way directions and your group, for the Winter Romp |
| Full description           | The [App Store description](app-store.md#description)                     |
| Category                   | Maps & Navigation                                                         |
| Contact email              | An address you read, entered there only                                   |
| Privacy policy             | `<API address>/privacy`                                                   |

The description names Winter Romp, so it needs the organizer's permission.

## Graphics

Use made-up names, trucks and group codes, and no real map until permission is granted.

| Asset              | Requirement                                                                 |
| ------------------ | --------------------------------------------------------------------------- |
| App icon           | 512 x 512 PNG, up to 1 MB                                                   |
| Feature graphic    | 1024 x 500 JPEG or PNG without transparency. **Not made yet**               |
| Phone screenshots  | 2 to 8, PNG or JPEG, 9:16 or 16:9, each side 320 to 3840 px                 |
| Tablet screenshots | At least 4, each side 1080 to 7680 px, for both the 7 inch and 10 inch sets |

Make the icon from the app's own, and don't commit it:

```bash
sips -z 512 512 apps/mobile/assets/icon.png --out play-icon.png
```

## App content

| Declaration             | Answer                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Privacy policy          | `<API address>/privacy`                                                                 |
| Ads                     | No                                                                                      |
| App access              | Some features are restricted: paste the instructions below                              |
| Target audience         | 18 and over. Choosing any group under 13 brings in the Families rules                   |
| Content rating          | Answer truthfully: users share content and their location; no violence, gambling or sex |
| News, health, financial | None                                                                                    |

**App access instructions:**

> No account is needed. The trail map works without any code. Enter event code `<event code>` on the Group or News tab, then join group `<group code>` on the Group tab. To try the driving view anywhere: on the Map tab, tap a trail, then "Practice driving this trail". To report or block: open a report on the map. To report a group name: Group tab > "Groups on the map" > "Report and hide".

## Data safety

Keep this in step with `apps/api/src/pages.ts` and the [App Privacy answers](app-store.md#app-privacy-answers).

- Collects or shares user data: **yes**
- Encrypted in transit: **yes**
- Users can ask for data to be deleted: **yes** (`<API address>/support`)

| Data type                         | What it is                                                   |
| --------------------------------- | ------------------------------------------------------------ |
| Location: precise and approximate | Shared positions, nearby search, and where a report was made |
| Personal info: name               | The name a person types for their group                      |
| Photos and videos: photos         | Photos in trail reports                                      |
| App activity: other user content  | Group names and tags, truck descriptions, notes, spot names  |
| Device or other IDs               | Notification token, and the app's random reporting key       |

For every type: **collected, not shared**, **optional**, purpose **app functionality**, and not processed only in memory. Cloudflare and Firebase work on our behalf, and what other users see is shown because the person chose to share it, which Google does not count as sharing. Recorded tracks and driving history stay on the device.

## Foreground service declaration

The app keeps location running with a `location` foreground service while someone shares with their group or records a track. It does **not** ask for background location (`ACCESS_BACKGROUND_LOCATION`), so that separate declaration does not apply.

| Field                 | Draft                                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use case              | User-initiated location sharing                                                                                                                                                                      |
| Description           | After the user turns on group sharing or starts recording a track, location updates continue with the screen off or in another app. A notification says so. Sharing turns itself off after 10 hours. |
| If delayed or stopped | The group sees an old position, or the recorded track has gaps, while trucks are moving                                                                                                              |
| Video                 | A link showing the switch being turned on, the notification, the screen locked, a second device updating, and it being turned off                                                                    |

Before recording, turn on event announcements in the app: on Android 13 and later the sharing notification stays out of the notification shade until notifications are allowed.

## User-generated content

Google's policy asks for terms accepted before posting, in-app reporting and blocking, and moderation. The app does these as described in the [review notes](app-store.md#review-notes). Organizers must check reports during the event.

## Build and upload

1. Set up [Android notifications](../README.md#push-notifications): put `google-services.json` in `apps/mobile`, and set `FCM_SERVICE_ACCOUNT` on the production server.
2. Deploy the server and set the app's address, as in [Production](app-store.md#production).
3. From `apps/mobile`, on a computer that has the private map:

```bash
npx eas-cli@latest build --platform android --profile production
```

4. Add a Google service account key for uploads with `npx eas-cli@latest credentials --platform android` (see [Expo's guide](https://docs.expo.dev/submit/android/)). Keep the key file out of the repository.

```bash
npx eas-cli@latest submit --platform android --profile production
```

This uploads a draft to the **internal testing** track; finish the release in Play Console. If Google refuses the first upload through the API, upload that `.aab` by hand once.

## Test on real devices

Before the closed test, on a phone and a tablet:

- Share with the screen locked for at least 30 minutes, and check the age of the position on a second device. Phone makers' battery savers can stop it.
- Record a track the same way.
- Receive an announcement.
- Join by QR code, post a report with a photo, flag it and block its author.
- Check the app with the system's dark theme on. `userInterfaceStyle` is not enforced on Android without `expo-system-ui`.
