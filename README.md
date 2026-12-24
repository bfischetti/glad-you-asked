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

Until `extra.googleClientId` (Android) or `extra.icloudContainerId` (iPhone) is set in `app.json`,
the app doesn't mention Google Drive or iCloud. In a dev build, start Metro with
`EXPO_PUBLIC_PRETEND_CLOUD` to use a pretend one, which is a folder on the phone. To change the value, restart Metro with `--clear` and reload the app; what was
saved stays.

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
moved to a later day has nothing to remember yet. Release builds just go Home.

```sh
xcrun simctl openurl booted 'gladyouasked://dev/notify?kind=before&seconds=10'
adb shell "am start -a android.intent.action.VIEW -d 'gladyouasked://dev/notify?kind=before&seconds=10'"
```
