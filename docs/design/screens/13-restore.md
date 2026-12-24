# 13 · First launch and Restore from backup

Issue #39. The first launch screen has no route: `app/index.tsx` draws it in Home's place (`src/ui/Welcome.tsx`), so Home can't flash by. Routes: `app/restore/index.tsx` (choose) and `app/restore/phrase.tsx` as one modal stack, opened from the first launch and from Settings → Backup.

## First launch

Shown instead of Home when the notebook is empty and neither choice has been made.

```
┌─────────────────────────────────────────┐
│                                         │
│                                         │
│ Glad You Asked                          │  largeTitle
│ Write down what your friends tell you,  │  body, textSecondary
│ and read it before you see them again.  │
│                                         │
│ Your notes stay on this phone. There's  │  callout, textSecondary
│ no account.                             │
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Start fresh                  │ │  primary dock
│ └─────────────────────────────────────┘ │
│          Restore from backup            │  text button
└─────────────────────────────────────────┘
```

- **Start fresh** → Home's empty state. No tour, no permission requests.
- **Restore from backup** → the choose screen. Closing it without restoring comes back here: the choice counts as made only on Start fresh or a finished restore. Otherwise one stray tap would hide the easiest way to restore.
- Never shown to someone who already has Friends, for instance after an update.

## Choose a backup

```
┌─────────────────────────────────────────┐
│ Cancel       Restore from backup        │
│                                         │
│ ON THIS PHONE                           │  Section; left out if there are none
│ ┌─────────────────────────────────────┐ │
│ │ Today at 14:32          Encrypted   │ │  newest first
│ ├─────────────────────────────────────┤ │
│ │ 12 Dec at 09:10     Not encrypted   │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Choose a file                       │ │  folder-open-outline; system picker
│ └─────────────────────────────────────┘ │
│ Backups you exported end in .gyasnap.   │  footer
└─────────────────────────────────────────┘
```

- `SettingRow`s in `Section`s. M3's cloud backups become another section here.
- "Choose a file" lets any file be picked: some apps change or hide the type. The app checks what it gets.
- Cancelling the system picker comes back here with no message.
- Then, in order: check the file → ask for the words if it's encrypted → confirm if the notebook isn't empty → restore. The words come before the warning, so nobody agrees to lose their notebook for a backup they can't open.

## Enter the words (encrypted only)

```
┌─────────────────────────────────────────┐
│ ‹ Back                          Cancel  │
│                                         │
│ Enter your recovery phrase              │  title
│ This backup, from 12 Dec at 09:10, is   │  body
│ encrypted. Type its 12 words in order.  │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ lemon orbit cabin …                 │ │  one multiline field, 4 lines, autofocus
│ │                                     │ │
│ └─────────────────────────────────────┘ │
│ 7 of 12 words                           │  footnote, textSecondary
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Continue                     │ │  above the keyboard
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

One field and not twelve: faster to type, works with paste, and easier with a screen reader. Input rules are in [12](./12-recovery-phrase.md). Return adds a space, not a line.

Continue is disabled until there are 12 words. Errors appear under the field in `danger`, in place of the counter, only after Continue; the text is kept and they go away on the next edit:

| Problem | Message |
| --- | --- |
| More than 12 words | "That's 13 words. A recovery phrase has 12." |
| Word not in the list | "Word 4, “lemno”, isn't one a recovery phrase can have. Check its spelling." |
| Words valid, phrase impossible (`badChecksum`) | "These words don't go together. Check their order and spelling." |
| `WrongPhraseOrCorrupt` | "These words don't open this backup. If you've reset your recovery phrase, use the words from before. If you're sure they're right, the backup is damaged." |

The last one names both causes because the app can't tell them apart (ADR-0004). No limit on tries.

## Replace the notebook?

Only when the notebook isn't empty. Native destructive confirm, haptic `warning`:

> **Replace everything in this notebook?**
> Your friends, notes and meetups will be replaced by the backup from 12 Dec at 09:10. This can't be undone.
> [Replace] [Cancel]

Added to the message when it applies, because a restore also changes how backups work:

- The backup is Not encrypted, and backups are off or Encrypted: "New backups won't be encrypted."
- The typed phrase isn't the stored one: "The words you just typed will be your recovery phrase from now on."

Cancel goes back to the choose screen.

## Restoring

The tapped row's value, or the Continue button, shows a spinner; everything else is disabled, and the modal can't be closed until it ends. It takes a second or two, so there is no progress bar.

- **Success:** everything closes and Home shows the restored notebook. Haptic `success`. Snackbar "Notebook restored. Backups are on, encrypted." or "Notebook restored. Backups are on, not encrypted."
- **A first backup is made right after restoring**, in the restored backup's mode, before the snackbar. So "Last backup" and "Backups kept" are never empty while backups are on, including after restoring from a file.
- If only that backup fails, the notebook stays restored and backups are off. Snackbar "Notebook restored, but backups are off. Turn them on in Settings." A phrase typed for this restore stays stored, because it opens the backup the owner has.
- Then, once on Home, notification permission is asked for if the restored notebook has an upcoming Meetup and it was never decided. If already denied, nothing is asked.

## Errors

Error banner on the choose screen, without a button: the next step is choosing again. Each ends the same way, because "did I lose anything?" is the first question.

| Case | Message |
| --- | --- |
| `NotASnapshot` | "That file isn't a Glad You Asked backup. Nothing was changed." |
| `UnsupportedVersion`, or a newer notebook schema | "That backup is from a newer version of the app. Update the app, then try again. Nothing was changed." |
| `Corrupt`, or `WrongPhraseOrCorrupt` before any words were asked for (damaged header) | "That backup is damaged and can't be read. Nothing was changed." |
| File can't be opened | "Couldn't open that file. Nothing was changed." |
| Restoring fails | "Couldn't restore that backup. Nothing was changed." |

The banner goes away on the next choice. Haptic `error`.

## States

| State | What shows |
| --- | --- |
| No backups on this phone | Only "Choose a file". No empty message. |
| Reading the list | Nothing for 300 ms, then skeleton rows. "Choose a file" works meanwhile. |
| A listed backup is damaged | It is listed; the error appears on tapping it. |
| Large text | The mode moves under the date. First launch scrolls above its dock. |

## Accessibility

- Rows: "Backup from today at 14:32, encrypted".
- The word counter isn't announced on every word; it is read when the field gets focus. Errors are announced.
- Restoring announces "Restoring…", then the snackbar.

## For the developer and QA

- Every Maestro flow that starts with `clearState` will meet the first launch screen and needs a "Start fresh" step first. One shared subflow keeps that in one place.
- `testID`s: `welcome-start`, `welcome-restore`, `restore-file`, `restore-backup-0`…, `restore-phrase`, `restore-continue`.
