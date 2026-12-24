# 15 · Where backups are saved (M3)

Issues #45 (iCloud Drive, iOS) and #46 (Google Drive, Android). Adds to [11](./11-backup.md) and [13](./13-restore.md); what isn't mentioned here stays as it is there. New route: `app/settings/backup/place.tsx`.

**Wording:** the UI says "Save to", "iCloud Drive" and "Google Drive". Never "target", "sync", "cloud" or "upload" on screen. In code it is a `BackupTarget`.

## The model

1. **Every backup is made on this phone first**, as today. With a cloud chosen, it is then also copied there. So being offline, signed out or full never stops a backup, and "falls back to this phone" needs no extra step.
2. **The owner chooses.** Nothing leaves the phone until iCloud Drive or Google Drive has been picked on screen. An app update never turns it on.
3. **Only new backups are copied.** Choosing a cloud makes a fresh backup in the current mode and sends that one. Older ones stay on the phone: they may be Not encrypted, and nobody agreed to send those.
4. **Say only what is true.** The app claims a backup is in the cloud only after it has arrived.

Each platform has one cloud: iCloud Drive on iOS, Google Drive on Android.

## Not configured: hidden

When the build has no iCloud container ID (iOS) or Google client ID (Android), **no trace of the cloud is shown**: no Save to row, no Save to step, no section in Restore, no "Coming soon". Screens 11 and 13 look as they do today. A saved choice of a cloud is then treated as This phone only.

"Not configured" is about the build. A phone that is signed out of iCloud still shows everything here, with the reason.

## Backup screen, on

```
┌─────────────────────────────────────────┐
│ ‹ Settings        Backup                │
│ ┌─────────────────────────────────────┐ │
│ │ Back up this notebook          (● ) │ │
│ ├─────────────────────────────────────┤ │
│ │ Mode                   Encrypted  ▸ │ │
│ ├─────────────────────────────────────┤ │
│ │ Save to             Google Drive  ▸ │ │  new
│ └─────────────────────────────────────┘ │
│ A backup is made after you write a      │
│ note, at most once an hour.             │
│ ┌─────────────────────────────────────┐ │
│ │ Last backup          Today at 14:32 │ │
│ ├─────────────────────────────────────┤ │
│ │ In Google Drive      Today at 14:32 │ │  new; only with a cloud chosen
│ ├─────────────────────────────────────┤ │
│ │ Backups kept                     10 │ │  on this phone
│ └─────────────────────────────────────┘ │
│ The last 10 are kept on this phone, and │
│ new ones are copied to Google Drive. To │
│ restore from there on another Android   │
│ phone you'll need your 12 words.        │
│                                         │
│ GOOGLE DRIVE                            │  Android, while signed in
│ ┌─────────────────────────────────────┐ │
│ │ Account            name@example.com │ │  not tappable
│ ├─────────────────────────────────────┤ │
│ │ Disconnect Google Drive             │ │  no chevron
│ └─────────────────────────────────────┘ │
│  … Recovery phrase, Export, Restore     │
└─────────────────────────────────────────┘
```

**"In iCloud Drive" / "In Google Drive"** is when the newest backup that has arrived there was made:

| Value | When |
| --- | --- |
| "Today at 14:32" | The newest one that arrived. It can be older than "Last backup" |
| "Copying…" | A copy is on its way, or we are still looking at what is there after signing in |
| "Waiting for internet" | Offline, and nothing has arrived yet |
| "Not yet" | Nothing has arrived yet, for any other reason |

**The footer** says what would survive losing the phone, so it depends on what has arrived, not on what was chosen. The first row that fits wins:

| Case | Footer |
| --- | --- |
| This phone only | Today's |
| Google access lost, or iCloud Drive off or signed out, whatever had arrived | "The last 10 are kept on this phone. If you lose it or delete the app, they go too." Nothing about the cloud: the app can't check it, and Google may have deleted the backups along with the access |
| Account full, or nothing has arrived for 3 days, with earlier ones there | "The last 10 are kept on this phone. New ones aren't reaching Google Drive, but the earlier ones are still there." Then the ending about restoring from the last two rows, by the mode of the newest one there |
| A cloud, nothing known to be there, while looking or copying | "The last 10 are kept on this phone. If you lose it or delete the app, they go too." |
| A cloud, nothing arrived yet, otherwise | "Nothing is in Google Drive yet. The last 10 are kept on this phone. If you lose it or delete the app, they go too." |
| A cloud, newest arrived one is Encrypted | "The last 10 are kept on this phone, and new ones are copied to Google Drive. To restore from there on another Android phone you'll need your 12 words." |
| A cloud, newest arrived one is Not encrypted | The same, ending "You can restore from there on another Android phone." |

On iOS, "iCloud Drive" and "another iPhone". The footer never says how many are in the cloud. The mode is that of the newest one **that arrived**, which can differ from the current mode. The footer goes by the cloud's trouble, even while "Last backup failed" takes the banner's place.

## Save to screen

`ChoiceRow`s with descriptions and a Continue dock, exactly like the Mode screen. Choosing a row only selects it.

```
┌─────────────────────────────────────────┐
│ ‹ Backup          Save to               │
│ ┌─────────────────────────────────────┐ │
│ │ Google Drive (recommended)        ✓ │ │
│ │ And on this phone. If you lose it,  │ │
│ │ you can restore on another Android  │ │
│ │ phone. You'll sign in with Google.  │ │
│ ├─────────────────────────────────────┤ │
│ │ This phone only                     │ │
│ │ If you lose the phone or delete the │ │
│ │ app, your backups go too.           │ │
│ └─────────────────────────────────────┘ │
│ Glad You Asked can only see its own     │  footer, Google Drive only
│ files in your Google Drive.             │
├─────────────────────────────────────────┤
│ [ Continue ]                            │
└─────────────────────────────────────────┘
```

iCloud's row reads "And on this phone. If you lose it, you can restore on another iPhone." There is no sign-in and no footer.

### When it appears

- **Turning backups on, first time:** Save to → Mode → words, if Encrypted. Place comes first because the Not encrypted warning depends on it. The recommended cloud is preselected; if it can't be used, This phone only is.
- **Turning on again:** straight to Mode. The place is remembered, as the phrase is.
- **From the Save to row:** the current place is selected and Continue is disabled until the other is chosen.
- **After updating from M2 with backups on:** nothing is asked. Save to reads "This phone only".

### Continue

| From → to | What happens |
| --- | --- |
| Turning on → iCloud Drive | Mode screen |
| Turning on → Google Drive | Google's sign-in, then the Mode screen |
| Turning on → This phone only | Mode screen |
| This phone only → a cloud, Encrypted | Sign-in if needed, then back to Backup. Snackbar "New backups will be saved to iCloud Drive too" |
| This phone only → a cloud, Not encrypted | The dialog below first, then the same |
| Cloud → This phone only | At once, no dialog. Same as Disconnect, below |

> **Save to Google Drive without encryption?**
> Anyone with access to your Google account can read these notes.
> [Save there] [Cancel]

If the first copy fails, the choice still stands: the notebook is safe on the phone, and the screen says what is in the cloud and what isn't. Backups count as on once the first one is made **on the phone**, as DECISIONS.md has it.

### The Not encrypted warning names the place

On the Mode screen, the dialog's body becomes:

| Place | Body |
| --- | --- |
| iCloud Drive | "Anyone with access to your iCloud account can read these notes." |
| Google Drive | "Anyone with access to your Google account can read these notes." |
| This phone only | "Anyone who gets one of these backups can read your notes." |

Switching mode keeps the place. A Not encrypted backup still waiting to be copied must not reach the cloud after switching to Encrypted (see [For the developer](#for-the-developer)).

## Google sign-in

Google's own sheet, opened only by a tap on Continue, Reconnect, or "Look in Google Drive" (Restore). Never on launch or by itself. It asks only for `drive.appdata`. Continue shows a spinner meanwhile.

| Result | What shows |
| --- | --- |
| Signed in | Continues |
| Cancelled | Still on Save to, nothing said. This phone only is one tap away |
| Signed in, permission not given | Error banner: "Glad You Asked needs your permission to keep backups in Google Drive. Try again and allow it." |
| Offline | Error banner: "You're offline. Connect to the internet, then try again." |
| Anything else | Error banner: "Couldn't connect to Google Drive. Try again." |
| No Google Play services | The row is disabled, with the description "This phone doesn't have the Google services it needs." |

A renewed token is silent. Nobody is told about it.

**After signing in, look at what is already there**, before saying anything about it: with the same account as before, this phone's earlier backups are still in Google Drive. "In Google Drive" and the footers then go by the newest one from this install (its ID and mode are in the file name). If looking fails, keep "Not yet" and the "Nothing is in Google Drive yet" footer until the next copy arrives: too careful is better than promising a backup that may not be there.

## Disconnect Google Drive (sign-out)

- At once, no dialog: nothing is lost. Same as choosing This phone only. Snackbar: "Disconnected. New backups are saved on this phone only. The ones in Google Drive are kept." The last sentence is left out if none had arrived.
- Backups stay on. To use another account: disconnect, then choose Google Drive again. Google shows its account list.
- The Google Drive section stays while signed in, even with backups off, so there is always a way out. Turning backups off doesn't sign out.
- **Sign out, don't revoke access.** Google deletes an app's hidden folder when the app is removed from the account, and revoking may count as that. It would delete every backup there.

iCloud has no sign-out in the app: choosing This phone only stops the copies. Snackbar: "New backups are saved on this phone only. The ones in iCloud Drive are kept." The last sentence is left out if none had arrived.

## When the cloud can't be used

Backups go on, on this phone. A warning banner under the header says so. One banner at a time; "Last backup failed" from 11 comes first, because then there is no backup at all.

| Case | Banner | Button |
| --- | --- | --- |
| iCloud signed out, or iCloud Drive off | "iCloud Drive is off on this phone, so backups are saved on this phone only. Turn it on in the phone's settings, under your name." | none; there is no reliable link to that page |
| Google access expired or withdrawn | "Google Drive is disconnected, so backups are saved on this phone only." | Reconnect |
| Account full | "Your iCloud is full, so new backups are saved on this phone only." / "Your Google storage is full, so…" | none |
| Nothing has arrived for 3 days although newer backups wait, whatever the reason | "Your newest backups haven't reached Google Drive. They're on this phone." | none |

- Being offline is normal and gets no banner until the 3 days.
- Banners go away by themselves after the next copy that arrives.
- **Backup row in Settings:** "Reconnect Google Drive", "iCloud Drive is off", or "iCloud is full" / "Google storage is full" in place of the mode. "Last backup failed" still wins. No notification and no badge.
- On the Save to screen, iCloud Drive is disabled while it is off, with "Turn on iCloud Drive in the phone's settings to use it."

## Restore

The choose screen gets a section for the cloud, under On this phone:

```
│ ON THIS PHONE                           │
│   Today at 14:32          Encrypted     │
│ GOOGLE DRIVE                            │
│   12 Dec at 09:10         Encrypted     │
│                                         │
│   Choose a file                         │
```

- **A backup in both places is listed once**, under On this phone. It opens faster and works offline.
- Newest first. The list appears on its own; On this phone and Choose a file never wait for it.

| State | What the section shows |
| --- | --- |
| Loading | "Looking in iCloud Drive…" with a spinner |
| Android, not signed in | A row, "Look in Google Drive". It opens the sign-in; same results as above, in this screen's banner |
| Nothing there | "No backups in Google Drive." With backups also on this phone: "No others in Google Drive." |
| iCloud signed out or off | "iCloud Drive is off on this phone. Turn it on in the phone's settings, then come back." Looks again on return to the app |
| Offline or failed | "Couldn't look in Google Drive." and a row, "Try again" |

- **Tapping a cloud backup** downloads it first; the row shows a spinner. Then as in 13. Failure banner: "Couldn't download that backup. Check your connection, then try again. Nothing was changed."
- **After restoring from the cloud**, new backups go there too. If the notebook wasn't empty and the place was This phone only, the Replace dialog adds "New backups will be saved to Google Drive too."
- **After restoring from the phone or a file**, the place stays as it was.
- **If new backups would then be Not encrypted and go to a cloud**, ask first; see below.
- **Signed in only to look**, then restored something else or closed: sign out again. Looking isn't choosing.

### Not encrypted, to a cloud: ask first

A restore takes on the backup's mode, so it can end with Not encrypted backups going to a cloud: a Not encrypted file restored while the place is Google Drive, or a Not encrypted backup restored from there. Nobody has agreed to that yet, so ask, **also when the notebook is empty**. Native dialog, after Replace if there was one, and before anything changes:

> **Save new backups to Google Drive without encryption?**
> Anyone with access to your Google account can read these notes.
> [Save there] [This phone only]

- **Save there:** restores, and new backups go to the cloud.
- **This phone only:** restores, and the place becomes This phone only (on Android, also signs out). What is already in the cloud stays there.
- Android's Back cancels the restore. Nothing was changed.
- Not asked if backups were already on, Not encrypted, and going to that same cloud: that was agreed before.
- When this follows, the Replace dialog leaves out "New backups will be saved to Google Drive too."

## Other copy that stops being true

- **Settings, About footer:** once a backup has arrived in the cloud, and backups are on, "Your notes stay on this phone, and in your backups in Google Drive." While Google access is lost, or iCloud Drive is off or signed out, it is "Your notes stay on this phone." again, because the app can't check.
- **Backups off, with some in the cloud:** the off footer becomes "New notes are only on this phone. The backups in Google Drive are kept." The phrase sentence from 11 follows it when a phrase is stored. "Backups kept" then has no footer of its own: "on this phone only" would be untrue, and the footer above already says it.
- **First launch** keeps "Your notes stay on this phone. There's no account.": true until the owner chooses otherwise.

## For the developer

- **Copy when:** right after a backup, on opening the app, and when the connection comes back while the app is open. Only the newest one waiting is sent. No promise of copying in the background.
- **Waiting copies must be taken back**, not just skipped, when the owner switches to Encrypted or to This phone only. On iOS a file written to the container is sent by the system later, so delete the ones that haven't arrived from the container (ADR-0005). On Android, drop them from the queue and stop one in progress.
- **Keep 10 per phone, not per account.** Put a random ID for this install in the cloud file's name (iOS has nowhere else to keep it), and delete only files with that ID. `FILE_NAME` in `src/domain/snapshotSchedule.ts` must accept such names, and older ones without an ID. To list a backup once, compare the names without the ID, and only for this install's own files. Otherwise a new phone where the owner tapped Start fresh would push out the old phone's backups, just when they're needed. Restore lists all of them.
- **iCloud "arrived"** means iOS reports the file as uploaded, not that it was written to the container. If the module from #44 can't tell, say so on #45: the "In iCloud Drive" row must then go, not guess.
- **iCloud files may not be on the phone yet** when listed; download before reading.
- Keep the iCloud folder out of the Files app, so nobody deletes a backup by mistake. Export is the way to get a file.
- Never log the account email. Store it only to show it, and drop it on disconnect.
- `testID`s: `backup-place`, `backup-cloud-last`, `backup-account`, `backup-disconnect`, `backup-reconnect`, `place-cloud`, `place-phone`, `place-continue`, `restore-cloud-0`…, `restore-cloud-connect`, `restore-cloud-retry`.
- **Without the owner's accounts**, a fake target must be able to produce every state in the tables above, so design and QA can check them before #42 and #43.

## Out of scope

- **Backups from other phones or earlier installs** are never deleted, so they stay in the owner's account. Deleting them from the app is [#118](https://github.com/bfischetti/glad-you-asked/issues/118). It matters most for Not encrypted ones.

## Accessibility

- "In Google Drive, Today at 14:32"; "Save to, Google Drive"; "Account, name@example.com".
- Banners are announced once, when they first appear while the screen is open. "Copying…" isn't announced.
- After sign-in, focus returns to the header of the next screen; after a cancel, to Continue.
- Large text: as in 11. The email wraps, never truncates: it is how the owner tells two accounts apart.
