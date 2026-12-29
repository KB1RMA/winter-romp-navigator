# Google Play submission

What to enter in Play Console for No Whining, and what is left to do. Google's rules were checked on December 24, 2026; Play Console is the authority if it disagrees.

The [App Store guide](app-store.md) has what both stores share: asking the organizer for permission, the description, the demo codes and how to keep them alive, the demo video, and deploying the production server. Its rule applies here too: **never commit event codes, group codes, keys, email addresses or names.**

## Start early

1. **Ask the organizer** as in [Before you submit](app-store.md#before-you-submit). Testers who have the event code can download the published map, so until permission is granted, give it only to people who may see it.
2. **Open a developer account** (a one-time fee) and finish identity verification.
3. **Plan for the testing period.** A personal account created after November 13, 2023 cannot publish to everyone until a closed test has had at least **12 testers opted in for 14 days in a row**, and then Google approves a production access request (usually within 7 days). A tester who leaves and rejoins starts their 14 days again, so invite more than 12. Organization accounts are not covered by this rule.
4. **Verify an Android phone** (new personal accounts): sign in to the Play Console app on a real, unrooted phone with Android 10 or later.
5. **Create the app** in Play Console: name No Whining, app (not game), free, English (United States).

If the 14 days do not fit before the event, a closed test can itself be how attendees get the app: they join by an email list or Google Group and install from Play.

## Store listing

| Field                      | Draft                                                                     |
| -------------------------- | ------------------------------------------------------------------------- |
| App name                   | No Whining                                                                |
| Short description (80 max) | Offline trail map, one-way directions and your group, for the Winter Romp |
| Full description           | The [App Store description](app-store.md#description)                     |
| Category                   | Maps & Navigation                                                         |
| Contact email              | An address you read, entered there only                                   |
| Privacy policy             | `https://nowhining.me/privacy`                                            |

The description names Winter Romp, so it needs the organizer's permission.

## Graphics

Use made-up names, trucks and group codes, and no real map until permission is granted.

| Asset              | Requirement                                                               |
| ------------------ | ------------------------------------------------------------------------- |
| App icon           | 512 x 512, 32-bit PNG with alpha, up to 1 MB                              |
| Feature graphic    | 1024 x 500 JPEG or PNG without transparency. In `docs/store`              |
| Phone screenshots  | 2 to 8, PNG or JPEG, 9:16 or 16:9, each side 320 to 3840 px               |
| Tablet screenshots | 4 or more recommended, each side 1080 to 7680 px, 7 inch and 10 inch sets |

The icon and feature graphic are ready: [play-icon.png](store/play-icon.png) and [play-feature-graphic.png](store/play-feature-graphic.png). The app's own icon is drawn in `apps/mobile/assets/icon.svg`.

## App content

| Declaration             | Answer                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Privacy policy          | `https://nowhining.me/privacy`                                                          |
| Ads                     | No                                                                                      |
| App access              | Some features are restricted: paste the instructions below                              |
| Target audience         | 18 and over. Choosing any group under 13 brings in the Families rules                   |
| Content rating          | Answer truthfully: users share content and their location; no violence, gambling or sex |
| News, health, financial | None                                                                                    |

**App access instructions:**

> The trail map and the rest need an account. Sign in: News tab > the person at the top right > Sign in, enter `<review address>`, tap "Email me a code", and type `<review code>`. No email is sent to this address; that code always works for it. Then enter event code `<event code>` on the Group or News tab, which also downloads the trail map, then join group `<group code>` on the Group tab, or start your own group there. To try the driving view anywhere: on the Map tab, tap the layers button, then "Map settings", and turn on "Demo mode" under Developer. Go back, tap a trail, then "Practice". To report or block: open a report on the map. To report a group name: Group tab > "Groups on the map" > "Report and hide".

Google requires these details to work at any time, and reviews again for new releases. A group is deleted about 5 days after it starts, so put a fresh group code here before every submission and [keep the demo alive](app-store.md#keep-the-demo-alive).

### Precise location declaration

Every app that asks for precise location (`ACCESS_FINE_LOCATION`) has to [declare why](https://support.google.com/googleplay/android-developer/answer/17033915). The form is due to open in December 2026, and compliance is mandatory from January 27, 2027.

| Field                    | Draft                                                                                                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use cases                | Live tracking, navigation, search nearby                                                                                                                                                            |
| Why coarse is not enough | Trails and junctions are too close together for an approximate position. The group map, one-way warnings, recorded tracks and finding people standing nearby all need the precise one, continuously |

## Data safety

Keep this in step with `apps/site/src/pages.ts` and the [App Privacy answers](app-store.md#app-privacy-answers).

- Collects or shares user data: **yes**
- Encrypted in transit: **yes**
- Users can create an account: **yes**, with a user name and other authentication (a code by email), and OAuth
- Delete account URL: `https://api.nowhining.me/account`
- Users can ask for data to be deleted without deleting the account: **yes** (`https://nowhining.me/support`)

| Data type                             | What it is                                                                  | Purpose                      |
| ------------------------------------- | --------------------------------------------------------------------------- | ---------------------------- |
| Location: precise and approximate     | Shared positions, nearby search, and where a report was made                | App functionality            |
| Personal info: name                   | The name a person types for their group                                     | App functionality            |
| Personal info: email address          | The address of the account                                                  | Account management           |
| Personal info: user IDs               | The account's id, and Apple's, Google's or Facebook's                       | Account management           |
| Photos and videos: photos             | Photos in trail reports                                                     | App functionality            |
| App activity: other user content      | Group names and tags, truck descriptions, notes, spot names                 | App functionality            |
| App info and performance: diagnostics | Performance and error details sent by Google's barcode scanner              | Analytics                    |
| Device or other IDs                   | Notification token, the app's random reporting key, Google installation IDs | App functionality, analytics |

For every type: **collected, not shared**, **optional**, and not processed only in memory. Cloudflare and Firebase work on our behalf. What other users see is sent because the person chose to share it, which falls under Google's exemption for [user-initiated actions](https://support.google.com/googleplay/android-developer/answer/10787469). Recorded tracks and driving history stay on the device.

The scanner and notification libraries are Google's. Check their current disclosures before submitting: [ML Kit](https://developers.google.com/ml-kit/android-data-disclosure) and [Firebase](https://firebase.google.com/docs/android/play-data-disclosure).

## Foreground service declaration

The app keeps location running with a `location` foreground service while someone shares with their group or records a track. It does **not** ask for background location (`ACCESS_BACKGROUND_LOCATION`), so that separate declaration does not apply.

| Field                 | Draft                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Use case              | User-initiated location sharing                                                                                                                                                                                                                              |
| Description           | After the user turns on group sharing or starts recording a track (ride tracking), location updates continue with the screen off or in another app. An ongoing notification says so once notifications are allowed. Sharing turns itself off after 10 hours. |
| If delayed or stopped | The group sees an old position, or the recorded track has gaps, while trucks are moving                                                                                                                                                                      |
| Video                 | A link showing sharing turned on, the notification, the screen locked, a second device updating and sharing turned off, then a track recording started and stopped                                                                                           |

Before recording the video, turn on event announcements in the app: on Android 13 and later the notification stays out of the notification shade until notifications are allowed.

## User-generated content

Google's policy asks for terms accepted before posting, in-app reporting and blocking, and moderation. The app does these as described in the [review notes](app-store.md#review-notes). Organizers must check reports during the event.

## Build and upload

1. Set up [Android notifications](../README.md#push-notifications): put `google-services.json` in `apps/mobile`, and set `FCM_SERVICE_ACCOUNT` on the production server.
2. Deploy the server and set the app's address, as in [Production](app-store.md#production).
3. [Publish the map](map-pack.md#publishing-a-map), then from `apps/mobile`:

```bash
npx eas-cli@latest build --platform android --profile production
```

4. Add a Google service account key for uploads with `npx eas-cli@latest credentials --platform android` (see [Expo's guide](https://docs.expo.dev/submit/android/)). **Save the key file outside the repository.** Git ignores it only if its name contains `service-account`, and Google's downloads usually don't.

```bash
npx eas-cli@latest submit --platform android --profile production
```

This uploads a draft to the **internal testing** track; finish the release in Play Console. If Google refuses the first upload through the API, upload that `.aab` by hand once.

5. **Start the closed test.** Internal testing does not count toward the 12 testers. In Play Console, promote the build to a closed testing track, add the testers and send them the opt-in link. Keep those testers off the internal list: someone opted in there [cannot join the closed test](https://support.google.com/googleplay/android-developer/answer/9845334) until they opt out.

## Test on real devices

Before the closed test, on a phone and a tablet:

- Share with the screen locked for at least 30 minutes, and check the age of the position on a second device. Phone makers' battery savers can stop it.
- Record a track the same way, and look for gaps in it.
- On Android 16, do both for a few hours. It [limits background jobs](https://developer.android.com/about/versions/16/behavior-changes-all) even beside a foreground service, and `expo-location` delivers positions through one.
- While recording with the screen locked, leave the group or let sharing time out, then open the app: the notification should change to "Recording your track".
- Receive an announcement.
- Join by QR code, post a report with a photo, flag it and block its author.
- Check the app with the system's dark theme on.
