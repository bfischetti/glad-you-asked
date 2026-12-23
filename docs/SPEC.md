# Friendship notes app: v1 spec

Dec 23, 2026 · @Bruno

## Goal and principles

Glad You Asked is a phone app that reminds me to write down what I remember after seeing a friend, and shows me those notes before the next time we meet. It replaces a habit I already have: bullets written on the way home or the next day.

- **Built for me first.** Two real users from day one (me on Android, my wife on iPhone), each with a strictly separate notebook. No accounts, no social features.
- **Capture must be fast.** Bullets plus a few tags, written when I’m tired on the way home.
- **The calendar exists only to trigger prompts.** A meetup is a time plus the friends who were there.
- **Data stays on the phone.** The only thing that leaves it is an encrypted backup in my own cloud account.
- **Simple first, iterate.** Anything not needed for the loop below waits until daily use shows it’s missing.

## Scope

| Area | In v1 | Deliberately out of v1 |
| --- | --- | --- |
| Platforms | iOS and Android from one Expo codebase | Laptop or web access |
| Capture | Typed bullets with tags, one note per friend | Voice input, LLM extraction of people and follow-ups |
| Meetups | Simple in-app list: friends, date and time, optional place | Reading from Google or Apple calendars |
| Follow-ups | Manual checkbox on `#followup` and `#situation` bullets | Automatic resolution, threads linking updates |
| People | Short list of people around each friend | Links between friends (couples, siblings) |
| Home screen | Upcoming meetups, then friends by most recently seen | Target frequencies, “haven’t seen in a while” nudges |
| Data | On-device SQLite, encrypted auto backup (iCloud Drive on iOS, Google Drive on Android) | Sync, sharing between notebooks |
| Security | Optional app lock (biometrics with PIN fallback) | Anything server-side |

## Core loop

Saving a meetup schedules both notifications. The note written afterwards becomes part of the brief for the next meetup with that friend.

*Diagram: Two notifications per meetup close the loop (core loop · one meetup, two notifications)*

+ Save meetup · friends and time
+ Before notification · 2 h before
+ Read the brief · tick follow-ups
+ Meetup · see friends
+ After prompt · 3 h after
+ Write bullets · one friend at a time
+ Note saved · tags and checkboxes
+ Encrypted backup · Google Drive
+ Save meetup → Before notification
+ Before notification → Read the brief
+ Read the brief → Meetup
+ Meetup → After prompt
+ After prompt → Write bullets
+ Write bullets → Note saved
+ Note saved → Encrypted backup
+ Note saved ⇢ Read the brief: feeds the next brief

For a group meetup, the brief and the capture step cover each attendee in turn.

## Data model

Notes belong to friends. A meetup only links friends to a time and schedules the notifications. Everything lives in on-device SQLite.

| Table | Key columns | Notes |
| --- | --- | --- |
| `friend` | id, name, created\_at | `last_seen` is derived from the latest note date |
| `relation` | id, friend\_id, name, relation, note | People around a friend: Sofía, daughter, born 2022 |
| `meetup` | id, starts\_at, place | Optional place |
| `meetup_friend` | meetup\_id, friend\_id | Attendees |
| `note` | id, friend\_id, meetup\_id (nullable), written\_at | One per friend per meetup, or standalone |
| `bullet` | id, note\_id, position, text, status (`open`, `done`, null), done\_at | Status only for `#followup` and `#situation` |
| `bullet_tag` | bullet\_id, tag | Fixed tags plus free-form ones |
| `scheduled_notification` | meetup\_id, kind (`before`, `after`), os\_notification\_id | So edits and deletes can cancel and reschedule |

## Capture and tags

Capture is a plain bullet list for one friend. Tags are typed inline (`#followup ask how the apartment search went`) and offered as quick chips above the keyboard.

| Tag | Meaning | Behaviour |
| --- | --- | --- |
| `#followup` | Something to ask next time | Gets a checkbox, stays open until ticked |
| `#situation` | Something ongoing in their life | Gets a checkbox, ticked when it’s over |
| `#person` | Someone in their life | Offers “add to people” to promote it into the relation list |
| `#sensitive` | Bring up carefully | Shown with a marker in the brief, never in notification text |
| anything else | Free-form | Filtering only |

For a group meetup the after prompt opens a short sequence, one screen per attendee (“What do you remember about Martín?”), each with a skip button.

## Friend brief and home screen

The brief is the friend’s page, built from tags so I never have to scroll through old notes. Top to bottom:

1. Open `#followup` items, each with a checkbox. Items open for a long time fade slightly.
2. Open `#situation` items, each with a checkbox.
3. People around them (the relation list).
4. The last 2 or 3 notes in full, newest first, with `#sensitive` bullets marked.
5. Older notes behind a “show more”.

The home screen shows upcoming meetups at the top, with the brief one tap away. Below that, all friends sorted by most recently seen, each row showing “last seen 3 months ago”. This is expected to change after real use.

## Notifications

Every meetup schedules two local notifications on the device when it’s saved. No push server is involved. Editing or deleting a meetup cancels and reschedules both.

| Notification | Default timing | Lock screen text | Tap opens |
| --- | --- | --- | --- |
| Before | 2 hours before the meetup, or 9:00 that day if that would be earlier | “Seeing Martín at 20:00, 2 follow-ups” | The friend’s brief (or a combined view for a group) |
| After | 3 hours after the start; if that falls after 23:00, the next day at 9:00 | “What do you remember about Martín?” | Capture, one screen per attendee |

Both timings are global settings, not per meetup. Lock screen text never includes note content.

If no notes are written after a meetup, nothing happens: no second prompt, no reminder. Keeping an “Add notes” action on the meetup for a few days is a possible later tweak.

## Backups and encryption

Backups run automatically, Daylio style, to the platform’s own cloud: iCloud Drive on iOS, Google Drive on Android. They’re encrypted on the phone with a key derived from a 12-word recovery phrase, so the file in Drive is useless without the phrase.

- **Key:** at setup the app generates 128 random bits, shows them once as a 12-word BIP39 phrase, and stores the phrase in the Keychain or Keystore. HKDF turns it into a 256-bit key. No slow KDF is needed because the input already has full entropy.
- **Cipher:** the SQLite export is encrypted with XChaCha20-Poly1305 before upload.
- **iOS target:** the app’s iCloud Drive container. No sign-in, because the user is already signed in to iCloud, and no third-party login, so App Store guideline 4.8 (Sign in with Apple) never comes up.
- **Android target:** the Google Drive app data folder (`drive.appdata` scope), hidden from the Drive UI and from other apps. Needs Google sign-in for Drive access only.
- **When:** after a note is saved, throttled to at most once an hour. The last 10 snapshots are kept.
- **Restore:** on a new phone, pick a snapshot from the same cloud and enter the 12 words. Moving between iOS and Android means exporting the file by hand.
- **App lock:** optional and local only. Biometrics with a PIN fallback. It’s separate from backup encryption, since a short PIN would be easy to brute-force offline against a backup file.
- **Interface:** both targets implement `BackupTarget` (`upload`, `listBackups`, `download`), so encryption and scheduling are shared.

## Stack and libraries

Expo with TypeScript, using a dev build (needed for Google sign-in and secure storage). Versions are to be pinned when the project starts.

| Need | Library |
| --- | --- |
| App framework | Expo (React Native), Expo Router |
| Local database | `expo-sqlite` |
| Local notifications | `expo-notifications` |
| Secure key storage | `expo-secure-store` |
| App lock | `expo-local-authentication` |
| Recovery phrase | `@scure/bip39` |
| Encryption and HKDF | `@noble/ciphers`, `@noble/hashes` |
| iCloud Drive (iOS) | Community module or a small custom Expo module; to be chosen |
| Google sign-in (Android) | `@react-native-google-signin/google-signin` |
| Drive upload (Android) | Drive REST API (`drive.appdata`) via `fetch` |

Distribution: a dev or preview build on my Android phone, and TestFlight for my wife’s iPhone.

## Later ideas and open questions

Candidates for after a few months of real use, in no particular order:

- Voice capture, with an LLM pulling out people, follow-ups and situations for confirmation
- Read-only calendar sync that suggests meetups instead of creating them
- “Haven’t seen in a while” nudges with a target frequency per friend
- Links between friends (couples, siblings)
- An “Add notes” action that stays on a meetup for a few days
- Laptop access, which would need a sync backend with end-to-end encryption

Open questions:

- [ ] Check that Glad You Asked is free on the App Store and Play Store
- [ ] Which iCloud Drive module to use, or whether to write a small native one
