# Glad You Asked: team operating manual

An Expo (React Native, TypeScript) app for iOS and Android: a personal notebook for being a more attentive friend. Built by a team of agents coordinated by an orchestrator running in Herdr.

## Read first, in this order

1. `CONTEXT.md`: the glossary. **Use its terms** in code, UI copy, issues and PRs (Friend, Note, Standalone note, Spoke on, Last in touch, Brief, Combined brief, Follow-up, Important date, Relation, Snapshot, Recovery phrase…). Never use its `_Avoid_` words.
2. `docs/DECISIONS.md`: resolved behaviour. **Wins over `docs/SPEC.md`** where they differ.
3. `docs/SPEC.md`: the original v1 spec.
4. `docs/adr/`: hard-to-reverse decisions. Don't "fix" them without a new ADR.
5. `docs/design/` (once it exists): design system and screen specs from the designer.

## Milestones

- **M1 Core loop**: friends, "Write about…" capture, tags, Brief, Relations, home, archive/delete, meetups, local notifications, Settings for timings, i18n layer.
- **M2 Safety**: Snapshot format, optional encryption with Recovery phrase, local snapshot scheduling, export/restore from file, app lock.
- **M3 Cloud**: iCloud Drive and Google Drive appdata `BackupTarget`s; needs the owner's Apple team and Google OAuth client.
- **M4 MVP changes**: owner feedback after the first install: welcome screen, Important dates, no Situations.
- **M5 Friends and family**: ready for a wider TestFlight group: iCloud Drive checked on a real iPhone, Drafts.
- **M6 Release pipeline**: each release the owner OKs is built and sent to TestFlight without anyone at the keyboard.

## Stack and code layout

- Expo (latest SDK, pinned), TypeScript `strict`, Expo Router, dev builds (`expo-dev-client`), `expo-sqlite`, `expo-notifications`, `expo-secure-store`, `expo-local-authentication`, `@scure/bip39`, `@noble/hashes`.
- `src/domain/`: pure TypeScript business rules (tag parsing, notification timing, Last in touch, Brief assembly, snapshot format). **No React or Expo imports.** Every rule gets Jest unit tests.
- `src/db/`: SQLite schema, versioned migrations, repositories.
- `src/i18n/`: all user-facing strings. **No hardcoded copy in components.** English only for now.
- `app/`: Expo Router screens; thin, calling domain and db.
- `e2e/`: Maestro flows (`*.yaml`), runnable on both platforms.
- Dates and times are formatted through the device locale; never hardcode formats.

## Workflow (everyone)

- **Never commit to `main`** and **never merge PRs**: only the orchestrator merges.
- One issue → one branch `<issue-number>-<short-slug>` → one worktree → one PR.
- Create the worktree from the main checkout:
  `git -C /Users/bruno/Projects/glad-you-asked fetch origin && git -C /Users/bruno/Projects/glad-you-asked worktree add ~/.herdr/worktrees/glad-you-asked/<branch> -b <branch> origin/main`
  QA and design reviewers check out an existing PR branch into their own worktree: `git worktree add ~/.herdr/worktrees/glad-you-asked/qa-<role>-pr<N> origin/<branch>` (detached is fine).
- **PR titles** follow [Conventional Commits](https://www.conventionalcommits.org): `type: what changed` or `type(scope): what changed`, for example `feat: keep a Draft when Capture closes`. CI checks it. The title becomes the commit message on `main`, so the orchestrator merges with it unchanged. The type decides the next version:

  | Type | Version |
  | --- | --- |
  | `feat`: something new for the owner | raises the middle number (1.0.0 → 1.1.0) |
  | `fix`, `perf`: something works better or faster | raises the last number (1.0.0 → 1.0.1) |
  | `docs`, `design` (specs), `refactor`, `test`, `build`, `ci`, `chore`, `revert` | none |

  A `!` before the colon (`feat!: …`) raises the first number, and so does a `BREAKING CHANGE:` line in a commit message. Use either only when the owner has agreed to it. The commit messages in a PR end up in the squash commit, so don't start a paragraph there with a type (`fix: …`) either: it becomes a change of its own in the release.
- PR body: `Closes #N`, what changed, how it was tested, screenshots or paths, and which gates it needs.
- Commits: small and imperative. End every commit message with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  and every PR description with
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Before pushing: `npm run typecheck && npm run lint && npm test` must pass.
- Clean up your worktree when your PR is merged or your review is done: `git worktree remove <path>`.

## Releases

**The owner decides when to release.** [release-please](https://github.com/googleapis/release-please) keeps one release PR open ("chore(main): release X.Y.Z") with the next version and `CHANGELOG.md`, worked out from the PR titles since the last release. It appears once there is a `feat`, `fix` or `perf`. Never edit its branch: it is rewritten on every merge to `main`. Never change a version by hand either.

1. The orchestrator or po proposes a release: the version, what is in it, and the notes for testers.
2. The notes go in `docs/releases/X.Y.Z.md`, through a normal PR (`docs: notes for X.Y.Z`). They are written for the people testing: plain text, Glossary terms, at most 4,000 bytes (TestFlight's limit for "What to Test"), and **nothing personal, as the repo is public**. CI on the release PR is red until they are on `main`. If the version changes after that, rename the file.
3. The owner OKs the version, its contents and the notes.
4. Only then, and with CI green on its latest commit, does the orchestrator merge the release PR, with its title unchanged. That makes the tag `vX.Y.Z` and the GitHub Release, with the notes on top.
   - The PR page doesn't show that CI run. Find it with `gh run list --workflow ci.yml --event workflow_dispatch --commit <head>`. The runs that say "action required" are GitHub holding back checks on a PR made by a bot: leave them.
5. The tag starts the TestFlight build by itself (`.github/workflows/testflight.yml`), which also sends it to the internal testers and the Friends group, with the notes. If it fails, see "Releasing a preview" in `README.md`.

## Labels and gates

All agents share one GitHub account, so GitHub "approve" reviews are impossible. **Sign-offs are labels plus a PR comment** headed with the gate name.

| Label | Meaning |
| --- | --- |
| `M1` / `M2` / `M3` (milestones) | Which milestone |
| `type:feature`, `type:bug`, `type:chore`, `type:design`, `type:spike` | Kind of work |
| `status:ready` | Fully specified, can be picked up |
| `status:in-progress` | Someone is on it |
| `status:blocked` | Waiting on something (say what in a comment) |
| `needs:android-qa`, `needs:ios-qa`, `needs:design-review` | Gates still to pass (set by the author on PR open) |
| `qa:android-pass`, `qa:ios-pass`, `design:approved`, `review:approved` | Gate passed (set by that gate's agent, which also removes the matching `needs:` label) |
| `changes-requested` | A gate failed; the comment lists what to fix |

A PR is mergeable when CI is green and it has every applicable pass label. Pure-logic or docs PRs with no UI change may skip QA and design gates; the author says so in the PR body.

## Devices and ports (avoid collisions)

- Android emulator for QA: AVD `gya_pixel_api35`. Designer: AVD `gya_design_api35`. One booted emulator per agent.
- iOS: if `xcode-select -p` is not Xcode, prefix commands with `DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer`. QA uses the simulator named `GYA QA iPhone`; the designer uses `GYA Design iPhone` (create with `xcrun simctl create` if missing).
- Metro ports: android-qa 8081, ios-qa 8082, designer 8083, coders 8090–8099 (pick by agent number).
- Evidence (screenshots, recordings, logs) goes in `~/.herdr/qa/glad-you-asked/pr-<N>/<role>/`; reference absolute paths in PR comments.
- **Device slots:** at most **2 agents** may have a booted emulator/simulator at once (RAM → swap fills the disk). Ask t4 for a device slot, shut the device down and report when done. Devs share the simulator `GYA Dev iPhone`.
- **Native builds are serialised:** ask the orchestrator (`hc send t4 "build slot?"`) before any `expo run:*`/`prebuild`/Gradle/Xcode build, and report when done. Only one runs at a time.
- **One native build per PR per platform.** QA builds it and drops the dev build at `~/.herdr/qa/glad-you-asked/pr-<N>/<platform>/` (`app-debug.apk` / `GladYouAsked.app`); the designer and others install that and run only Metro. Delete `android/`, `ios/`, DerivedData and `node_modules` from worktrees you're done with: disk is tight.
- Run long builds in an `hc` terminal (`hc run --bg --name <x> ...` then `hc wait <x>`), not in your own shell tool.

## Talking to the orchestrator

The orchestrator is Herdr terminal `t4`. Report with `hc send t4 "<one-line result, PR/issue link>"` when you finish, get blocked, or need a decision. Don't start other agents. Don't ask the human directly; route questions through the orchestrator.
