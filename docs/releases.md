# Releases

There are two versions, each with its own release pull request, changelog and tag. Only [release-please](https://github.com/googleapis/release-please) changes them.

|           | App                                                      | Services                                                           |
| --------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| Covers    | iPhone and Android                                       | The API, web map and website                                       |
| Tag       | `v1.2.0`                                                 | `services-v1.2.0`                                                  |
| Changelog | [apps/mobile](../apps/mobile/CHANGELOG.md)               | [CHANGELOG.md](../CHANGELOG.md)                                    |
| Counts    | Changes in `apps/mobile`                                 | Every change, because the web map is built from the app's code too |
| A release | Sends the iPhone app to TestFlight and publishes the APK | Deploys to production, the API first                               |

1. Merge pull requests as usual. Their titles become the changelogs, so write them for someone reading those. The test server and test web map are updated on every merge. The website has no test copy.
2. Release-please keeps the release pull requests up to date.
3. Merge one when you want to release it. **That is the approval: nothing asks again.** It tags the commit and drafts a GitHub release.
4. The tag starts [Release: iPhone and Android apps](../.github/workflows/release-app.yml) or [Release: API, web map and website](../.github/workflows/release-services.yml). The app's runs every check again; the services' waits for the ones already running on `main`. Then it releases, and publishes the draft once everything worked.

**When both are waiting, release the services first.** The app may need what is new in the API. The API must also keep working with the apps people already have.

| Title                                                       | After 1.0.0 | In the changelog |
| ----------------------------------------------------------- | ----------- | ---------------- |
| `feat: …`                                                   | 1.1.0       | Yes              |
| `fix: …`, `perf: …`, `revert: …`                            | 1.0.1       | Yes              |
| Any type with `!`, such as `feat!: …`                       | 2.0.0       | Yes              |
| `docs`, `style`, `chore`, `refactor`, `test`, `build`, `ci` | None        | No               |

Never push a release tag yourself, or edit a release pull request: release-please writes over it.

An app release builds both apps without any keys, then signs them and sends the iPhone app to TestFlight. Neither app waits for the other. The APK is published once both worked. Once Apple lists the iPhone app, its part of the changelog is saved as **What to Test** in TestFlight. Submitting to the App Store stays a step you take in App Store Connect.

**To practice,** run **Release: iPhone and Android apps** by hand under **Actions**. It builds both apps from `main`, and signs and publishes nothing.

## Shared code

A change only in `packages/shared` counts for the services, not the app, and its pull request says so. If phones need it, also change something in `apps/mobile` in the same pull request, such as a test that covers it.

## When something goes wrong

- **A release failed:** run its failed jobs again. If a services release stopped because the checks on `main` failed, run those again first. An app release stays a draft until both apps worked. If only Android failed, the iPhone app is already on TestFlight and is not sent again.
- **TestFlight has no notes:** run the failed job again, or type them in App Store Connect. The app itself is not sent again.
- **Apple refused the iPhone app after it was sent:** run all jobs again, which gives it a new build number.
- **A fix can't wait for a release:** run **Deploy: API**, **Deploy: Web map** or **Deploy: Website** by hand under **Actions**. It puts everything on `main` live for that part, without asking, once the checks on `main` pass. If they failed, run them again first.
- **Go back to an earlier version:** open that release's **Release: API, web map and website** run and run all its jobs again, within 30 days. The database is not rolled back.

## Which build is this

Every build says its version and commit under **About**, and opens that commit on GitHub:

- **Phone apps:** in **Map settings** and on the **Group** tab. The number after the version is the store's build number.
- **Web map:** at the end of the menu at the top left. The version is that of the services.
- **Website and account pages:** at the bottom of each page. The version is that of the services.

**Go by the commit.** The web map can be ahead of the version it shows: the test copy is updated by merges that change it, and the real one can be deployed by hand. A build made on someone's own computer says "with changes" if the app's files were not all committed, and one made by EAS says "maybe", because it cannot tell.

## Check a download

Each release comes with signed records of which commit and workflow built the APK, and of the JavaScript packages the app depends on. Check them with the [GitHub CLI](https://cli.github.com/):

```bash
gh attestation verify no-whining-v1.1.0.apk --repo KB1RMA/winter-romp-navigator
```

```bash
gh attestation verify no-whining-v1.1.0.apk --repo KB1RMA/winter-romp-navigator --predicate-type https://cyclonedx.org/bom
```

The iPhone app has a record too, of the file sent to Apple. It cannot be checked on a phone, because Apple signs the app again.

Without a connection to GitHub, add `--bundle` with the matching `.sigstore.json` file from the release.

## Set up once

1. Give the release-please GitHub App access to this repository, with read and write access to contents, issues and pull requests.
2. Under **Settings > Environments**, create `release`, allow only the `main` branch, and add no reviewers: it runs on every merge. Give it the app's client ID and private key:

   ```bash
   gh secret set RELEASE_APP_CLIENT_ID --env release
   ```

   ```bash
   gh secret set RELEASE_APP_PRIVATE_KEY --env release < private-key.pem
   ```

3. Under **Settings > Rules > Rulesets**, add a tag ruleset for `v*` and `services-v*` that restricts creations, updates and deletions, with only the app on its bypass list.
4. Let `services-v*` tags use the `production` environment, beside `main`.
5. Under **Settings > General > Pull Requests**, set the default squash commit message to the pull request's title. Otherwise a pull request with one commit uses that commit's title, which nothing checks.
6. Under **Settings > General > Releases**, turn on immutable releases, so that nobody can change published files.
7. Under **Settings > Environments**, create `app-release`. Allow only tags matching `v*`, and add no reviewers. Only the release-please app can make those tags, so nothing else can use the signing keys.
8. Set up the [Android signing key and Firebase file](sideload.md#set-up-once), and the [iPhone keys](#iphone-keys).
9. Turn it on:

   ```bash
   gh variable set RELEASE_PLEASE --body true
   ```

### iPhone keys

The certificate and profile last a year. Make new ones before they run out, and set the secrets again: apps already installed keep working. Keep the files outside this repository.

1. **Certificate:** in Xcode, open **Settings > Accounts**, choose the team, then **Manage Certificates**. Add an **Apple Distribution** certificate, then right-click it and export it with a password.

   ```bash
   base64 -i ~/no-whining-distribution.p12 | gh secret set IOS_CERTIFICATE_BASE64 --env app-release
   ```

   ```bash
   gh secret set IOS_CERTIFICATE_PASSWORD --env app-release
   ```

2. **Profile:** on the [Apple Developer site](https://developer.apple.com/account/resources/profiles/list), add an **App Store Connect** distribution profile for `me.nowhining.navigator` with that certificate, and download it.

   ```bash
   base64 -i ~/Downloads/No_Whining.mobileprovision | gh secret set IOS_PROFILE_BASE64 --env app-release
   ```

3. **Upload key:** in App Store Connect, under **Users and Access > Integrations > App Store Connect API**, add a team key with the **App Manager** role. Apple lets you download it only once. The issuer ID is above the list of keys.

   ```bash
   gh secret set APP_STORE_CONNECT_KEY --env app-release < ~/Downloads/AuthKey_XXXXXXXXXX.p8
   ```

   ```bash
   gh secret set APP_STORE_CONNECT_KEY_ID --env app-release
   ```

   ```bash
   gh secret set APP_STORE_CONNECT_ISSUER_ID --env app-release
   ```
