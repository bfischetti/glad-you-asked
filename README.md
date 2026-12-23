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
(`brew install mobile-dev-inc/tap/maestro`), then, with the dev build installed on one
booted simulator or emulator and Metro running:

```sh
maestro test e2e/smoke.yaml                      # Metro on 8090
maestro test -e METRO_PORT=8081 e2e/smoke.yaml   # Metro on another port
```

The flow opens the dev build through its `exp+glad-you-asked://expo-development-client` link so it
connects to Metro on `localhost:METRO_PORT`. On Android, forward the port first:
`adb reverse tcp:<port> tcp:<port>`. With more than one device booted, pass
`--device <id>`.
