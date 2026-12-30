# Releases

One version covers the whole project. It is in `apps/mobile/app.json`, and only [release-please](https://github.com/googleapis/release-please) changes it.

1. Merge pull requests as usual. Their titles become the changelog, so write them for someone reading that.
2. Release-please keeps one release pull request open, with the next version and [CHANGELOG.md](../CHANGELOG.md).
3. Merge it when you want to release. That tags the commit, such as `v1.1.0`, and drafts a GitHub release.
4. The tag starts [Release Android APK](../.github/workflows/release-android.yml). It builds and signs the APK, adds it to the draft and publishes that.

| Title                                                       | Next version | In the changelog |
| ----------------------------------------------------------- | ------------ | ---------------- |
| `feat: …`                                                   | 1.1.0        | Yes              |
| `fix: …`, `perf: …`, `revert: …`                            | 1.0.1        | Yes              |
| Any type with `!`, such as `feat!: …`                       | 2.0.0        | Yes              |
| `docs`, `style`, `chore`, `refactor`, `test`, `build`, `ci` | None         | No               |

To choose the version yourself, put `Release-As: 1.2.0` at the end of a commit message on `main`.

Never push a `v*` tag yourself, or edit the release pull request: release-please writes over it.

If the workflow fails, run its failed jobs again. The release stays a draft until everything worked.

The iPhone app is not part of this yet: [build it by hand](app-store.md) from the tag, so it gets the same version. The server and the websites still go live on every merge.

## Check a download

Each release comes with signed records of which commit and workflow built the APK, and of the JavaScript packages the app depends on. Check them with the [GitHub CLI](https://cli.github.com/):

```bash
gh attestation verify no-whining-v1.1.0.apk --repo KB1RMA/winter-romp-navigator
```

```bash
gh attestation verify no-whining-v1.1.0.apk --repo KB1RMA/winter-romp-navigator --predicate-type https://cyclonedx.org/bom
```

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

3. Under **Settings > Rules > Rulesets**, add a tag ruleset for `v*` that restricts creations, updates and deletions, with only the app on its bypass list.
4. Under **Settings > General > Pull Requests**, set the default squash commit message to the pull request's title. Otherwise a pull request with one commit uses that commit's title, which nothing checks.
5. Under **Settings > General > Releases**, turn on immutable releases, so that nobody can change published files.
6. Set up the [Android signing key and Firebase file](sideload.md#set-up-once).
7. Turn it on:

   ```bash
   gh variable set RELEASE_PLEASE --body true
   ```
