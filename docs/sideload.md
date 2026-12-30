# Android without the Play Store

## Install

1. On the Android phone or tablet, open the [latest release](https://github.com/KB1RMA/winter-romp-navigator/releases/latest) and download the `.apk` file.
2. Open it. Android asks you to let your browser or file app install unknown apps: allow it, then go back and tap **Install**.
3. Open the app and sign in. The trail map downloads once you are let in, so do this while you have signal.

The app does not update itself. To update, install the newer `.apk` over the old one, which keeps what is on the device.

The APK and the Play Store version are signed with different keys, so one cannot update the other. To switch, uninstall first. That erases what is only on the device, such as recorded tracks, so export them before you do.

## Publish a release

Merge the app's release pull request: see [releases](releases.md). The [Release Android APK](../.github/workflows/release-android.yml) workflow then checks the code, builds and signs the APK, and publishes the release.

The version must be higher than every one already released, or Android would refuse the update. Minor and patch numbers go up to 99.

## Set up once

### Signing key

Android installs an update only if it is signed with the same key. **If the key is lost, everyone has to uninstall before they can update.** Keep it and its password somewhere safe, outside this repository.

```bash
keytool -genkeypair -v -keystore ~/no-whining-release.keystore -alias romp -keyalg RSA -keysize 4096 -validity 10000
```

In GitHub, under **Settings > Environments**, create `android-release`. Under **Deployment branches and tags**, allow only tags matching `v*`. Add yourself as a required reviewer if each release should wait for approval: you have 30 days to give it. Anyone who can push a `v*` tag chooses what the workflow does, so [protect those tags](releases.md#set-up-once) too. Then give it the two secrets:

```bash
base64 -i ~/no-whining-release.keystore | gh secret set ANDROID_KEYSTORE_BASE64 --env android-release
```

```bash
gh secret set ANDROID_KEYSTORE_PASSWORD --env android-release
```

### Notifications

Get `google-services.json` as in [Push notifications](../README.md#push-notifications), then add it as a repository secret. The build fails without it, because announcements would never arrive.

```bash
gh secret set GOOGLE_SERVICES_JSON < apps/mobile/google-services.json
```

### Passkeys and the email link

The server must know the key, or passkeys do not work in the APK and the approval email's link opens a web page first. The workflow's summary shows the certificate's SHA-256 digest. Add it to `ANDROID_CERT_SHA256` as in [Passkeys](accounts.md#passkeys), beside the Play Store's if you have one, separated by a comma.

### Server

The APK talks to `https://api.nowhining.me`. To point releases elsewhere, set the repository variable `ANDROID_API_URL`.
