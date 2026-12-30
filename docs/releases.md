# Releases

There are two versions, each with its own release pull request, changelog and tag. Only [release-please](https://github.com/googleapis/release-please) changes them.

|           | App                                        | Services                                                           |
| --------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Covers    | iPhone and Android                         | The API, web map and website                                       |
| Tag       | `v1.2.0`                                   | `services-v1.2.0`                                                  |
| Changelog | [apps/mobile](../apps/mobile/CHANGELOG.md) | [CHANGELOG.md](../CHANGELOG.md)                                    |
| Counts    | Changes in `apps/mobile`                   | Every change, because the web map is built from the app's code too |
| A release | Builds, signs and publishes the APK        | Deploys to production, the API first                               |

1. Merge pull requests as usual. Their titles become the changelogs, so write them for someone reading those. The test server and test web map are updated on every merge. The website has no test copy.
2. Release-please keeps the release pull requests up to date.
3. Merge one when you want to release it. That tags the commit and drafts a GitHub release.
4. The tag starts [Release Android APK](../.github/workflows/release-android.yml) or [Release services](../.github/workflows/release-services.yml). Approve it on GitHub when it asks. It publishes the draft once everything worked.

**When both are waiting, release the services first.** The app may need what is new in the API. The API must also keep working with the apps people already have.

| Title                                                       | After 1.0.0 | In the changelog |
| ----------------------------------------------------------- | ----------- | ---------------- |
| `feat: …`                                                   | 1.1.0       | Yes              |
| `fix: …`, `perf: …`, `revert: …`                            | 1.0.1       | Yes              |
| Any type with `!`, such as `feat!: …`                       | 2.0.0       | Yes              |
| `docs`, `style`, `chore`, `refactor`, `test`, `build`, `ci` | None        | No               |

Never push a release tag yourself, or edit a release pull request: release-please writes over it.

The iPhone app is not part of this yet: [build it by hand](app-store.md) from the app's tag, so it gets the same version.

## Shared code

A change only in `packages/shared` counts for the services, not the app, and its pull request says so. If phones need it, also change something in `apps/mobile` in the same pull request, such as a test that covers it.

## When something goes wrong

- **A release failed:** run its failed jobs again. It stays a draft until everything worked.
- **A fix can't wait for a release:** run **Deploy API**, **Deploy web map** or **Deploy website** by hand under **Actions**. It puts everything on `main` live for that part.
- **Go back to an earlier version:** open that release's **Release services** run and run all its jobs again, within 30 days. The database is not rolled back.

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

3. Under **Settings > Rules > Rulesets**, add a tag ruleset for `v*` and `services-v*` that restricts creations, updates and deletions, with only the app on its bypass list.
4. Let `services-v*` tags use the `production` environment, beside `main`.
5. Under **Settings > General > Pull Requests**, set the default squash commit message to the pull request's title. Otherwise a pull request with one commit uses that commit's title, which nothing checks.
6. Under **Settings > General > Releases**, turn on immutable releases, so that nobody can change published files.
7. Set up the [Android signing key and Firebase file](sideload.md#set-up-once).
8. Turn it on:

   ```bash
   gh variable set RELEASE_PLEASE --body true
   ```
