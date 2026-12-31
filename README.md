# Glad You Asked

A phone app for being a more attentive friend: write down what you remember after talking to a friend, and read it before the next time.

- [Glossary](CONTEXT.md) · [Decisions](docs/DECISIONS.md) · [Spec](docs/SPEC.md) · [ADRs](docs/adr/)
- How the agent team works: [CLAUDE.md](CLAUDE.md)

## Development

Requires Node 26 (`.nvmrc`), Xcode (iOS) and the Android SDK. The app uses a dev build
(`expo-dev-client`), not Expo Go.

```sh
npm install
npm run typecheck && npm run lint && npm test   # must pass before pushing
npx expo run:ios --port <port>        # builds and installs on a simulator, starts Metro
npx expo run:android --port <port>    # same, on a booted emulator
```

If `xcode-select -p` is not Xcode, prefix iOS commands with
`DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`. Ports per agent are listed in
`CLAUDE.md`.

## End-to-end tests (Maestro)

Flows live in `e2e/*.yaml` and run on both platforms. Install Maestro once
(`brew install mobile-dev-inc/tap/maestro`). Then, with the dev build installed on one
booted simulator or emulator and Metro running, pass the Metro port with `-e METRO_PORT`:

```sh
maestro test -e METRO_PORT=8081 e2e/smoke.yaml   # Metro on 8081
METRO_PORT=8082 npm run e2e                      # every flow; npm run e2e alone uses 8090
```

Flows don't set a default `METRO_PORT`, because an `env:` block in a flow overrides `-e`.
Always pass it: plain `maestro test` without `-e` leaves the link unresolved. `npm run e2e`
passes `-e METRO_PORT=${METRO_PORT:-8090}` for you.

The smoke flow opens the dev build through its `exp+glad-you-asked://expo-development-client`
link so it connects to Metro on `localhost:<METRO_PORT>`. On Android, forward the port first:
`adb reverse tcp:<port> tcp:<port>`. With more than one device booted, pass `--device <id>`.

### Cloud backups without the accounts

The app offers iCloud Drive on an iPhone. Until `extra.googleClientId` is set in `app.json`, it
doesn't mention Google Drive on Android. In a dev build, start Metro with
`EXPO_PUBLIC_PRETEND_CLOUD` to use a pretend one, which is a folder on the phone. To change the
value, restart Metro with `--clear` and reload the app; what was saved stays.

```sh
EXPO_PUBLIC_PRETEND_CLOUD=ok npx expo start --port <port> --clear
```

| Value | What happens |
| --- | --- |
| `ok` | Everything works, as `pretend@example.com` |
| `slow` | Works, but each step takes 8 seconds ("Copying…", "Looking in …") |
| `offline`, `failed` | Copying and looking fail; on Android signing in too |
| `full` | Copying fails with that reason |
| `accessLost` | Android: signing in works, copying fails. iPhone: iCloud Drive is off |
| `noDownload` | Only opening a backup from there fails |
| `cancelled`, `notAllowed` | Android only: signing in ends that way |
| `noServices` | Android only: the phone has no Google services |

### Testing notifications without waiting

In a dev build, this link makes the real notification of the earliest planned Meetup fire after
some seconds. Use `kind=before` or `kind=after`. Then leave the app open, send it to the
background or kill it, and tap the notification. For `kind=after` the Meetup must be today: one
moved to a later day has nothing to remember yet. `kind=date` fires the reminder of the next
Important date; opening the app again puts it back on its own day. Release builds just go Home.

```sh
xcrun simctl openurl booted 'gladyouasked://dev/notify?kind=before&seconds=10'
adb shell "am start -a android.intent.action.VIEW -d 'gladyouasked://dev/notify?kind=before&seconds=10'"
```

## Releasing a preview

Builds for real phones are made by [EAS Build](https://docs.expo.dev/build/introduction/), with the
profiles in `eas.json`.

| Profile | Android | iPhone |
| --- | --- | --- |
| `development` | Dev build (APK) by link; needs Metro | Dev build by link, only for iPhones registered with `eas device:create` |
| `preview` | APK by link | TestFlight |
| `production` | App bundle for the Play Store | App Store. Out of scope for now |

All three have the same app ID, so a phone holds one at a time, and they share its notebook. Export
a backup before changing from one to another: if the phone refuses to update the app, it has to be
deleted first, and its notebook and backups go with it.

**iPhone.** Merging the release PR, after the owner's OK, makes the release and starts its build.
`CLAUDE.md`, "Releases", has the steps up to there. Then, with nobody at the keyboard:

1. `.github/workflows/testflight.yml` checks that the tag's commit is on `main`, that the tag
   matches `version` in `app.json`, that `docs/releases/X.Y.Z.md` exists, and that typecheck, lint
   and tests pass on that commit. If not, nothing is built.
2. It starts `.eas/workflows/testflight.yml` on EAS, which builds the `preview` profile and uploads it
   to TestFlight. EAS holds the Apple credentials.
3. When Apple has processed the build, the same EAS workflow puts `docs/releases/X.Y.Z.md` in "What to
   Test", adds the build to the Friends group and submits it for Beta App Review. Internal testers get
   it at once, the Friends group when Apple approves.

The run on GitHub waits for EAS, and fails if it fails. It doesn't wait for Apple's review. What to do
when it fails depends on whether the build is in App Store Connect → TestFlight:

- **It isn't there:** start again for the same tag. That makes a new build with the next build number,
  and the version stays the same.

  ```sh
  gh workflow run testflight.yml -f tag=vX.Y.Z
  ```

- **It is there**, but the notes, the group or the review failed: fix the cause, then redo only that
  step, without a new build.

  ```sh
  gh workflow run testflight.yml -f tag=vX.Y.Z -f asc_build_id=<ID>
  ```

  **Nothing checks that the ID belongs to this release.** A wrong one sends another build to the Friends
  group under this release's notes, and a tester who has updated can't go back. So take the ID from this
  tag's own run, and compare before starting:

  1. Open the failed run for this tag on expo.dev (the GitHub run's log links to it). Its build shows the
     version and build number.
  2. Find the ID in the log of the "Upload and send to testers" job, after "Apple build". If Apple hadn't
     processed the build yet, it isn't there: open the build in App Store Connect → TestFlight and take
     the last part of the page's address.
  3. In App Store Connect, check that the build with that ID has the same version **and** build number as
     in step 1, and that the version is the tag's.

| Cause | Fix |
| --- | --- |
| Apple took longer than 30 minutes to process the build | Wait until it is done |
| The group wasn't found | Correct `TESTFLIGHT_EXTERNAL_GROUP`, below |
| Another build is still in Beta App Review | Wait for Apple, or take that build out of review |
| "Missing Compliance" | Answer Apple's encryption question (#162) |

A mistake in the code of a release can't be fixed this way: it needs a new release. One in the
workflows can: they are taken from `main`.

**Android**, by hand:

```sh
npm install --global eas-cli
eas login
eas build --profile preview --platform android    # prints a link to the APK
```

EAS counts the build number up by itself for `preview` and `production`. The version people see is
`version` in `app.json`. The release PR raises it, together with `package.json`; don't change it by
hand.

### What the owner must fill in

The app IDs are already set in `app.json`: `com.bfischetti.gladyouasked` on both platforms. They
can't change after the first upload to a store. None of the values below is a secret, except
the Expo token. Keys, keystores, tokens and passwords never go in the repo.

| What | Where it goes | How to get it |
| --- | --- | --- |
| Expo account | `owner` and `extra.eas.projectId` in `app.json` | Run `eas init`, which writes both |
| Apple team ID (#42) | `submit.preview.ios.appleTeamId` in `eas.json` | Apple Developer → Membership details: 10 letters and digits |
| TestFlight app ID (#42) | `submit.preview.ios.ascAppId` in `eas.json` | Make the app in App Store Connect, then App Information → Apple ID: only digits |
| iCloud container (#42) | `extra.icloudContainerId` in `app.json` | Done: `iCloud.com.bfischetti.gladyouasked`, assigned to the app ID in Apple Developer → Identifiers |
| Expo token (#161) | GitHub → Settings → Environments → `testflight`, as the secret `EXPO_TOKEN` | In this order, before the first run: 1. Make the environment, and under Deployment branches allow only `main`. If a run comes first, GitHub makes it without that limit, and any branch could read the token. 2. Make a robot token on expo.dev → Account settings → Access tokens. 3. Add it to the environment, not to the repository secrets |
| TestFlight groups (#161) | GitHub → Settings → Environments → `testflight`, as the variable `TESTFLIGHT_EXTERNAL_GROUP` | The exact name of the Friends group in App Store Connect → TestFlight. The internal group isn't set anywhere: turn on automatic distribution for it there |
| App Store Connect connection (#161) | expo.dev → the project → Project settings → General → Connections | Only needed to send a build to testers again without a new build |
| Google client ID (#43) | `extra.googleClientId` in `app.json` | Google Cloud → Clients: the ID of a **Web application** client. See below |

`extra.googleClientId` can wait: until it is set, the app doesn't mention Google Drive.

**Google Drive (Android).** In one Google Cloud project:

1. Turn on the Google Drive API.
2. Set up the consent screen with only the `drive.appdata` scope, and set the publishing status to
   **In production**. In "Testing", [Google ends access after 7
   days](https://support.google.com/cloud/answer/15549945): backups would stop reaching Google Drive
   every week until someone taps Reconnect. In production, no list of test users is needed, also
   not for a second Google account. Anyone who signed in during "Testing" has to sign in again.
   Google lists this scope as [non-sensitive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth),
   which needs only its basic verification; check in the console what it asks for.
3. Make an **Android** client for the package `com.bfischetti.gladyouasked` for each key that signs
   the app. These IDs aren't copied anywhere, but signing in fails without them.
   - Builds from `expo run:android`: SHA-1
     `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`, the debug key every Expo
     project has.
   - Builds from EAS: the "SHA1 Fingerprint" that `eas credentials --platform android` shows, after
     the first build.
4. Make a **Web application** client, and put its ID in `extra.googleClientId`.

**Encryption question (iPhone).** Apple asks every build about US export rules. The app encrypts
backups (ADR 0004) with the phone's own AES-256-GCM, and makes the keys with HKDF from a library. The
owner answered in App Store Connect: standard algorithms, not offered in France. That was before the app
used the phone's own cipher, and the answer stays the same. Apple asked for no document, so `app.json`
sets `ios.infoPlist.ITSAppUsesNonExemptEncryption` to `false`, and builds no longer wait for the answer.
If the app is offered in France, Apple needs a document first (#172). If the encryption changes, read
[Apple's explanation](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations)
again and update this answer.

**iCloud environment (iPhone).** `plugins/withICloudBackups.js` sets
`com.apple.developer.icloud-container-environment` to `Production`, which TestFlight needs. EAS only
copies it from the entitlements when it exports the app, and never sets it itself.
