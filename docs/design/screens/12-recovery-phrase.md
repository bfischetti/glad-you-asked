# 12 · Recovery phrase

Show, confirm (#36), view and reset (#37). The 12 words are the only way to read encrypted backups, and nobody can recover them. These screens go slower than the rest of the app on purpose.

Routes: `app/recovery-phrase/new.tsx` and `confirm.tsx` as one modal stack; `app/settings/backup/phrase.tsx` (view) pushed from Backup.

## Rules for every screen that shows or takes the words

- Never logged, never in an error report, never in a route param. Pass the phrase in memory.
- Hidden in the app switcher whether or not App lock is on, with the cover from [14](./14-app-lock.md). iOS also blurs the app behind the cover, in case the cover comes late.
- Screenshots are blocked on both platforms while the words are shown or typed, and work again after leaving (`expo-screen-capture`).
- Words can't be selected and there is no Copy button: a clipboard may sync to other devices.
- While these screens or Restore are open, a tapped notification waits, as it does for forms. Add their routes to the list in `NotificationTaps.tsx`, or a Brief could open on top of the words.
- **Reinstalling on iOS:** the Keychain outlives the app, so an old phrase could be reused without the owner ever seeing it. When Get started is tapped on the welcome screen ([16](./16-welcome.md)), clear any phrase or key left by the deleted install, before anything can use it (#36, #135). Never one that this notebook uses or is setting up. Android already does this on uninstall, and the words on paper still open the old backups.
- Word inputs: no autocorrect, no capitals, no spell check, no autofill.

## Step 1: your recovery phrase

Opened from Continue on the Mode screen ([11](./11-backup.md)) when no phrase is stored, or from Reset.

```
┌─────────────────────────────────────────┐
│ Cancel                                  │
│                                         │
│ Your recovery phrase                    │  title
│ These 12 words are the only way to read │  body
│ your encrypted backups. If you lose     │
│ them, nobody can get them back.         │
│                                         │
│ ┌─────────────────────────────────────┐ │  surface card, border, radius.md
│ │  1  lemon           7  winter       │ │  number: textSecondary, tabular
│ │  2  orbit           8  cradle       │ │  word: bodyStrong
│ │  3  …               9  …            │ │
│ │  6  …              12  …            │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Write them on paper, in this order, and │  callout, textSecondary
│ keep them somewhere other than this     │
│ phone.                                  │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        I've written them down       │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

- Two columns read **down**: 1–6 left, 7–12 right, as people copy a list. One column when the text size is above 1.3×. Words never truncate or break.
- The phrase is generated once per flow. Going to step 2 and back shows the **same** words.
- Nothing is stored yet.

## Step 2: check your words

```
┌─────────────────────────────────────────┐
│ ‹ Back                          Cancel  │
│                                         │
│ Check your words                        │  title
│ Type these three from what you wrote    │  body
│ down.                                   │
│                                         │
│ Word 3                                  │  label
│ ┌─────────────────────────────────────┐ │
│ │                                     │ │  autofocus
│ └─────────────────────────────────────┘ │
│ Word 7                                  │
│ ┌─────────────────────────────────────┐ │
│ │ wintr                               │ │  danger outline
│ └─────────────────────────────────────┘ │
│ That isn't word 7.                      │  footnote, danger
│ Word 11                                 │
│ ┌─────────────────────────────────────┐ │
│ │                                     │ │
│ └─────────────────────────────────────┘ │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Turn on backups              │ │  above the keyboard
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

- Three positions, ascending, from `pickConfirmationPositions`. They stay the same for the whole flow, so going back to look up a word is useful.
- Return moves to the next field; on the last one it submits. Capitals and spaces around a word are ignored.
- The button is disabled until all three have text. Nothing is judged while typing.
- **Wrong:** every wrong field gets the `danger` outline and "That isn't word 7."; correct ones are left as they are. Focus goes to the first wrong one, haptic `error`. A field's error goes away when it is edited. No limit on tries.
- **Right:** as in "After accepting" in [11](./11-backup.md): spinner, first backup with the new phrase, back to the Backup screen. **The new phrase counts only once that backup is written.** Until then it is provisional, and a phrase stored before stays the one in use.
- The button says what happens: "Turn on backups"; when switching mode, "Encrypt new backups"; after Reset, "Use new phrase".
- If storing the phrase or making the first backup fails: banner "Couldn't make a backup. Try again.", fields kept. Try again uses the same new phrase. If the owner leaves instead, the new phrase and its key are dropped, as the dialog below says. Nothing was encrypted with them, so nothing is lost.
- **App killed in between:** the same as leaving. On the next launch a provisional phrase is dropped, along with any backup made with it.

## Leaving before the end

Cancel or Android back, on either step, including after a failed first backup. (On iOS, swiping the modal down does nothing, as on Capture.) Leaving always asks, because words already on paper would stop being valid:

> **Stop setting this up?**
> The words you've seen won't work. You'll get new ones next time.
> [Stop] [Keep going]

"Stop" is destructive. After it, everything is as before: backups off, or in the old mode, or with the old phrase after a Reset. "Back" from step 2 to step 1 doesn't ask.

## View recovery phrase (#37)

- Row on Backup, shown while backups are on and a phrase is stored: in Encrypted mode, and in Not encrypted mode after leaving Encrypted, because older encrypted backups still need it. Hidden when no phrase is stored or it can't be read, and while backups are off (DECISIONS.md).
- Tapping always asks for biometrics or the phone's passcode first, even if App lock has just been unlocked. Cancelled or failed: stay on Backup, no message (the system has already said so).
- **Phone without a passcode:** dialog "Set a passcode first" / "To see your recovery phrase, this phone needs a passcode, so that nobody else can see it." [Open phone settings] [Cancel].
- The screen is step 1's sentence, card and paper advice, pushed, without a dock. The title, "Your recovery phrase", is in the header only, not repeated above the text.
- It closes when the app goes to the background. Coming back shows Backup.

## Reset recovery phrase (#37)

Row under View, **only in Encrypted mode**: the reset ends with an encrypted backup, which makes no sense while the mode is Not encrypted.

**Reset without View:** in Encrypted mode, Reset also shows when the stored phrase is missing or can't be read. There is nothing to view then, so the View row is hidden. Encrypted backups fail until there is a phrase, and a new one is the way out. The dialog and steps are the same.

Native destructive confirm, haptic `warning`:

> **Reset your recovery phrase?**
> Encrypted backups made until now can only be read with the old words. Without them, they can't be read at all.
> [Reset] [Cancel]

Then steps 1 and 2 with a new phrase. **The old phrase stays in use until the first backup with the new one is written**; only then is it replaced. Snackbar: "Your new recovery phrase is in use."

## Accessibility

- Each word is one element, "Word 1, lemon", read in number order and not row by row.
- Fields are labelled "Word 7 of your recovery phrase". Errors are announced, and are part of the field's label while shown.
- Large text: the screen scrolls and the dock stays. With the keyboard open, the focused field and its error stay visible.

`testID`s: `phrase-word-1`…`12`, `phrase-continue`, `phrase-check-3` (position), `phrase-confirm`, `backup-view-phrase`, `backup-reset-phrase`. Maestro reads the words from step 1 to answer step 2.
