# Decisions from the spec grilling (2026-12-23)

Resolutions of ambiguities in [SPEC.md](./SPEC.md). Where this file and the spec disagree, this file wins. Vocabulary lives in [CONTEXT.md](../CONTEXT.md); hard-to-reverse choices in [adr/](./adr/).

## Product shape

- **Writing notes is the main flow; meetups are secondary.** The home screen's primary action is **"Write about…"**: search for a Friend, or add a new one from the same search box, then write bullets. Most use is expected to go through this path, not through notifications.
- **"Write about…" is for one Friend at a time** (owner, 2026-12-29; it could pick several before). Tapping a Friend, or adding one, opens Capture straight away. The **Spoke on** date is set in Capture (default today). It creates a **Standalone note** and never creates a hidden Meetup. Notes about the same occasion are not linked to each other.
- **Writing about several Friends in a row happens only after a group Meetup**, from its notification (see Group meetups).
- From "Write about…", leaving Capture with nothing unsaved, or with a Draft that wasn't changed, goes back to the search, so a wrong tap costs nothing.
- The Brief has an "Add note" action that opens the same capture screen with that Friend preselected.

## Last in touch and dates

- **Last in touch** = latest of (past Meetups the Friend attended, with or without a Note) and (Standalone notes' Spoke on dates). Home rows read "in touch 3 weeks ago". Calls count; there is no contact-type field (a free-form `#call` tag is available if wanted).
- A Note shows "Spoke on 12 Dec" at the top. For Meetup notes it's the Meetup date; for Standalone notes it defaults to today and is editable to any date up to today (never in the future). `written_at` is metadata only.

## Notes outlive meetups (ADR-0001)

- Deleting a Meetup, or removing a Friend from it, turns the affected Notes into Standalone notes that keep the Meetup's date. Deleting a Meetup with notes confirms: "2 notes will be kept as standalone notes." Deleting a Note is always its own explicit action.

## Drafts

M5, #111. Losing a half-written Note is the worst thing Capture can do.

- What is typed in Capture is kept on this phone as a **Draft** while typing, also when editing a Note. It survives the app being closed, killed or restarted.
- **A Draft belongs to what it was started for**: (1) a Note being edited, (2) a Friend at a Meetup, or (3) a Standalone note about a Friend. Each of these has at most one (a deleted Meetup is the exception, below), and Capture brings back only the Draft of what it was opened for. So Add note and Write about… never open an unfinished edit or a Meetup's Draft. Writing about someone else leaves it alone.
- Home offers to continue every Draft for as long as there is one, not only after a restart. Capture never opens by itself, and there is no notification. This isn't the "pending notes" row below: it is only there when something was left unsaved.
- A Draft goes away only when it is saved or discarded, when all the text of a new Note is deleted, or when its Friend, or the Note being edited, is deleted.
- **Leaving never forces a choice between saving and losing text** (owner, 2026-12-29). When something is unsaved, and was changed since Capture opened, Cancel asks: **Keep draft**, **Discard** or **Keep writing**. Keep draft from "Write about…" goes to home, where the Draft is offered. Discard removes the whole Draft, also what was there before. A Draft that was opened and not changed closes without asking, and is kept. Skip works the same way, and then goes on to the next attendee.
- If its Meetup is deleted or its Friend is removed from it, a Meetup's Draft becomes one for a Standalone note with the Meetup's date. If that Friend already has one, both are kept: home offers both, and Add note and Write about… open the one changed last.
- **What counts as a Draft:** for a new Note, text; a changed date alone doesn't. If all the text of a new Note's Draft is deleted, it stops being one: Cancel and Skip don't ask, and it is gone. For a saved Note, any change, also only its Spoke on date or clearing all its text. Saving an edit never undoes a Follow-up ticked or reopened in the meantime.
- **A Draft keeps its own Spoke on date**, not the day it is continued, and Capture makes that clear.
- **A Draft is always just one Note.** After a group Meetup, continuing one from home doesn't go on with the attendees who were left.
- The confirmations for deleting a Friend and for restoring say so when a Draft would go too.
- Drafts aren't in Snapshots, and a restore removes them with the rest of the notebook. Like the notebook, they stay out of the phone's own cloud backup.

## Bullets and tags

- Tags are parsed from bullet text on every save; text is the source of truth. Several tags per bullet are allowed. Removing `#followup` from the text removes the checkbox.
- Fixed tags: `#followup`, `#sensitive`. **`#person` is not a fixed tag** (it's free-form if typed).
- **There are no Situations** (owner, 2026-12-25, #134). `#situation` is a free-form tag like any other: shown in the text, offered as a filter, and among the tag chips only if the owner uses it enough, with no rule of its own. Bullets that have it keep their text and lose their checkbox; whether they were Open or Done is dropped. With `#followup` as well, a Bullet is still a Follow-up. Older Snapshots restore the same way.
- Ticking moves an item out of the Brief's open list; it stays struck through in its Note with "done 3 Jan" and can be unticked from either place.
- Merging two Bullets (Backspace at the start of a Bullet) where one is Open and one is Done gives an **Open** Bullet: never hide an open item by accident.
- Open Follow-ups older than **90 days** (from their Note's Spoke on date) are shown faded. Tunable constant.
- Sensitive Follow-ups still count in notification text ("2 follow-ups"); notification text never includes content.
- Tag chips above the keyboard: the two fixed tags first, then the owner's most-used free-form tags.

## Relations

- Relations are a **hand-edited** section on the Brief (add, edit, remove: name, relation, note). No promotion from bullets, no suggestions. Never linked to Friends.

## Important dates

Owner, 2026-12-25 (#136); details in `docs/design/screens/17-important-dates.md`.

- A Friend can have any number of **Important dates**: a Birthday, or one with the owner's own label. Each has a day and month and an optional year, which gives "turns 35" or "5 years".
- On the Brief they come after Follow-ups. On home they are in Upcoming, next to Meetups, from 14 days before until the end of the day.
- **Reminder at 09:00 on the day, every year.** Not a setting. 29 February is reminded on 28 February in years without one.
- **The notification names a Birthday but never the owner's own label** ("An important date for Martín today"): notification text never has anything the owner wrote.
- Archived friends' dates give no reminders and aren't on home; unarchiving brings both back.
- They are in Snapshots. Older Snapshots restore with none.

## Meetups and notifications

- **Meetups can only be created for a future time.** Past conversations go through "Write about…".
- **Before**: later of (start − 2 h) and 09:00 that day, but never later than the start; if 09:00 is after the start, use start − 2 h. If the computed time has already passed when saving, skip the before notification.
- **After**: start + 3 h (or the chosen offset); if that falls in the quiet window **23:00–09:00**, it moves to the next 09:00 (e.g. a 00:30 Meetup prompts at 09:00 the same morning, not 03:30).
- Times are wall-clock in the phone's timezone at scheduling time; rescheduled only when the Meetup is edited. No travel handling in v1.
- Once a Meetup has passed it leaves "Upcoming" and is gone from home. No "pending notes" row (deferred, as in the spec).

## Group meetups

- **Combined brief** (opened from a group *before* notification): one scrolling screen with a compact section per attendee (name, open Follow-ups with checkboxes). No Relations or old notes; tapping a name opens that Friend's full Brief. A single-friend Meetup opens the full Brief directly.
- Notification text: at most 2 names then "+N": "Seeing Martín, Lucía +1 at 20:00, 5 follow-ups"; with none, "… · nothing to follow up". Never content.
- After-prompt: one capture screen per attendee in the order they were added, each with skip. Quitting midway keeps the notes saved so far; there is no later reminder.

## Friend lifecycle

- Friend search is accent- and case-insensitive ("martin" finds "Martín"); *Add "…"* appears below existing matches to discourage duplicates.
- Search results: word-start matches first, then other matches; within each, by Last in touch (most recent first), ties by name.
- The add row is always last. If the query exactly equals (accent/case-insensitive) an existing Friend's name, it reads **Add another "Martín"** (two friends can share a name). If the exact match is an Archived friend, show **"Martín" is archived · Unarchive** (unarchives them, and opens Capture or, when planning a Meetup, picks them) above the add row.
- Rename from the Brief. **No merge in v1.**
- **Archive** (v1): hides a Friend from home and from "Write about…" search; reachable via "show archived" on home; all data kept; reversible.
- **Delete**: permanent; removes the Friend's Notes, Bullets, Relations and Important dates and their Meetup attendance. A Meetup left with no attendees is deleted with its scheduled notifications. Confirmation names the Friend and note count ("Delete Martín and 14 notes?"). Older backups still hold the data.

## Backups (M2 local + file, M3 cloud targets)

- Backups are **off by default** and switched on in **Settings → Backup** (there are no accounts or profiles; it's "Settings").
- Turning backups on asks for a mode (ADR-0002):
  - **Encrypted (recommended)**: generate the 12-word phrase, show it, confirm 3 random words; only then enable and take a first snapshot immediately.
  - **Not encrypted**: explicit warning that names where backups are saved (M3: iCloud, Google or this phone; see below); enable and snapshot immediately.
- The mode can be switched later; new snapshots use the new mode, old ones are left as they were. Switching to Encrypted runs the phrase flow.
- Turning backups **off** stops automatic snapshots; keeps the phrase and existing snapshots. Turning back on reuses the same phrase. **Reset recovery phrase** is separate, explicit, and warns that old encrypted backups become unreadable.
- The phrase can be viewed again while backups are on, behind app lock or the device passcode (deliberate change from the spec's "shown once").
- Snapshot file: same format for both modes, with a versioned header stating encrypted/unencrypted; restore detects the mode and only asks for the 12 words when needed.
- **Encrypted Snapshots use the phone's own AES-256-GCM** (owner, 2026-12-31; ADR-0004), not the spec's XChaCha20-Poly1305. Encrypted Snapshots from before this can't be restored, and the app says so. The Recovery phrase stays the same. Until the public release, format changes don't have to keep older encrypted Snapshots readable.
- **Export backup** (share sheet) is available while backups are on, in the current mode.
- **Restore from backup** is always available in **Settings → Backup**, and only there: a new install doesn't offer it (owner, 2026-12-25, #135). It replaces everything (confirm if the notebook isn't empty) and turns backups on in the restored file's mode.
- Automatic snapshots: after a Note save, throttled to at most once an hour, last 10 kept.
- **M2** writes snapshots to the app's own storage and delivers export/restore from file. **M3** adds iCloud Drive (iOS) and Google Drive appdata (Android) as `BackupTarget`s.
- A human-readable (Markdown/JSON) export is **out of v1** (later idea).

Confirmed for the M2 screens (PR #97; details in `docs/design/screens/11`–`14`):

- **Where Snapshots go on iOS:** a folder excluded from the phone's iCloud backup, like the notebook's, not the app's document directory. Not encrypted Snapshots must not leave the phone by themselves.
- **Backups are on only once the first Snapshot is written.** If it fails, they stay off (or in the old mode), with a retry. A new Recovery phrase also counts only from then: if the owner leaves first, it is dropped with its key, and after a reset the old one stays.
- Until M3, the Backup screen says that Snapshots are on this phone only and go with it.
- **View recovery phrase** shows while backups are on and a phrase is stored, in either mode. **Reset recovery phrase** shows only in Encrypted mode.
- **The first launch shows a welcome screen**, once: the app's name, one line on what it's for, and "Get started" (#135, `docs/design/screens/16-welcome.md`). It counts as answered only on Get started and never comes back, also after a restore. It doesn't mention accounts or where notes are kept, for now.
- **Restore's confirmation** also says so when it will change the backup mode or the stored phrase.
- **A first Snapshot is taken right after a restore**, in the restored mode. If only that fails, the notebook stays restored and backups are off.
- **Reinstalling on iOS:** when Get started is tapped on the welcome screen, any Recovery phrase or key left in the Keychain by a deleted install is cleared. Nothing is cleared if the notebook has a phrase in use or being set up, also when backups are off: it still opens the older Snapshots.
- **App lock when the phone no longer has a passcode:** the app stays locked and asks for one to be set in the phone's settings. It never unlocks by itself.

Confirmed for the M3 cloud targets (PR #117; details in `docs/design/screens/15-cloud-backup.md`). These win over #45 and #46 where they differ:

- **The owner chooses where backups are saved** when first turning them on: iCloud Drive (iOS) or Google Drive (Android), recommended, or this phone only. The cloud is never turned on by itself, nor by an app update.
- **Every Snapshot is made on this phone first**, then copied to the chosen cloud. Backups are still on once the first one is written on the phone.
- **Cancelling Google's sign-in** stays on that choice. It doesn't turn backups on.
- **The Not encrypted warning names the actual place**: the iCloud account, the Google account, or this phone. Builds with no cloud configured keep the text they have.
- **A restore that would send Not encrypted backups to a cloud asks first**, naming the account, also when the notebook is empty. The alternative is this phone only.
- **Google's sign-in opens only from a tap**: when choosing Google Drive, reconnecting, or looking for backups to restore there (this widens ADR-0003, which has it only for turning on Drive backups).
- **The last 10 are kept per phone, not per account.** A phone deletes only its own Snapshots from the cloud, so a new phone can't push out the old one's. Restore lists them all. Deleting the ones from other phones or earlier installs is out of scope (#118).
- **Disconnecting Google Drive signs out but never revokes access**, because that could delete the Snapshots there.

## App lock (M2)

- Biometrics with fallback to the **device passcode** (via `expo-local-authentication`), not an app-specific PIN.
- Off by default; turning it on in Settings requires one successful authentication.
- Locks on cold start and when returning from background after more than **1 minute** (constant, not a setting).
- While enabled, app content is hidden in the OS app switcher.
- Opening from a notification requires unlocking first, then routes to the Brief or capture.

## Friends and family testing (M5)

Owner, 2026-12-28.

- Before a public release, friends and family test the app through TestFlight. The public release is a later milestone, shaped by their feedback.
- **The wider group is invited only once a build has iCloud Drive backups that were checked on a real iPhone** (#42, #45) and keeps Drafts (#111). Until then it is the owner and one or two people who know it's early.
- Feedback comes through TestFlight itself. Nothing is added to the app for it (#145 is for the public release). Testers are asked to check a screenshot before sending it: it leaves the phone, and can show names and Notes.
- No accounts: ADR-0003 stands (ideas: #145, #146).

## Language and formats

- UI is **English only** in v1, but **every user-facing string goes through an i18n layer** from day one (no hardcoded copy), so locales can be added later as translation files.
- Dates and times follow the device locale and 12/24 h setting; never hardcoded formats.
- Fixed tags stay ASCII/English (`#followup`, `#sensitive`) regardless of UI language.

## Small defaults

- **Notification timings in Settings (M1):** Before = 1 h / **2 h** / 3 h / morning of (09:00); After = 1 h / 2 h / **3 h** / next morning (09:00). The 23:00 cutoff and 09:00 are fixed constants.
- **Friends with no Notes** show **"no notes yet"** on their home row (alongside "in touch …" if a past Meetup exists). Friends with no Last in touch sort at the bottom. Archived friends are hidden.
- **Notification permission** is requested the first time a Meetup or an Important date is saved, not on first launch. If denied, it still saves and a one-line hint explains reminders are off. After a restore, it is also requested if the restored notebook has an upcoming Meetup, or an Important date of a Friend who isn't archived, and it was never decided; if it was denied, it isn't asked again.
- **Brief notes:** the 3 most recent Notes in full, then "show more" loads older ones 10 at a time.
- **Capture:** Enter starts a new bullet; empty bullets are dropped on save; a Note with zero bullets is not saved (counts as skip). Notes and bullets remain editable later from the Brief.
- **Out of v1:** full-text search across notes. In: Friend search, and filtering a Friend's notes by free-form tag on their Brief.
- **Spec open questions → M3 issues:** spike to choose the iCloud Drive module; store-name availability check (assigned to the owner).
