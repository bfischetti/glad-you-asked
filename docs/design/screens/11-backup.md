# 11 · Settings → Backup

Routes: `app/settings/backup/index.tsx` and `app/settings/backup/mode.tsx`, both pushed from Settings. Built from the Settings components (`Section`, `SettingRow`, `ChoiceRow`), so it looks like the rest of Settings on each platform.

The Recovery phrase screens are in [12](./12-recovery-phrase.md), Restore in [13](./13-restore.md).

**Wording:** in the UI a Snapshot is "a backup", as in DECISIONS.md ("Export backup", "Restore from backup"). Code keeps `Snapshot`. Never "backup file", "export" as a noun, or "snapshot" on screen.

## What each issue builds

| Issue | Parts |
| --- | --- |
| #34 | Backup row in Settings, off and on states, Mode screen with Encrypted unavailable, Not encrypted warning |
| #35 | "Last backup failed" banner, the automatic footer |
| #36 | Encrypted option available |
| #37 | Mode row opens the Mode screen, turning off and on again, Recovery phrase section |
| #38 | Export backup row |
| #39 | Restore from backup row |

A row whose issue hasn't landed is left out, not shown as "Coming soon". The one exception is Encrypted, below.

## Row in Settings

Replaces the disabled "Backup · Coming soon" row. Value: "Off", "Encrypted" or "Not encrypted"; "Last backup failed" when the last try failed (#35).

## Layout: off

```
┌─────────────────────────────────────────┐
│ ‹ Settings        Backup                │  native header, small title
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Back up this notebook          ( ○) │ │  switch row
│ └─────────────────────────────────────┘ │
│ Your notes are only on this phone. If   │  footer
│ you lose it, they're gone.              │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Restore from backup               ▸ │ │  always here (#39)
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Layout: on

```
┌─────────────────────────────────────────┐
│ ‹ Settings        Backup                │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Back up this notebook          (● ) │ │
│ ├─────────────────────────────────────┤ │
│ │ Mode                   Encrypted  ▸ │ │  ▸ from #37; plain text until then
│ └─────────────────────────────────────┘ │
│ A backup is made after you write a      │  footer, from #35
│ note, at most once an hour.             │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Last backup          Today at 14:32 │ │
│ ├─────────────────────────────────────┤ │
│ │ Backups kept                      3 │ │
│ └─────────────────────────────────────┘ │
│ The last 10 are kept, on this phone     │  footer
│ only. If you lose the phone or delete   │
│ the app, they go too.                   │  + " Export one to keep a copy
│                                         │     somewhere else." from #38
│ RECOVERY PHRASE                         │  #37, see 12
│ ┌─────────────────────────────────────┐ │
│ │ View recovery phrase              ▸ │ │
│ ├─────────────────────────────────────┤ │
│ │ Reset recovery phrase             ▸ │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Export backup                       │ │  #38
│ ├─────────────────────────────────────┤ │
│ │ Restore from backup               ▸ │ │  #39
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

The "on this phone only" footer matters: until M3 a backup doesn't survive losing the phone, and the owner must not believe it does.

## The switch

New component `SwitchRow` in `GroupedList`: label left, native `Switch` right (`accent` track when on). The whole row toggles. `accessibilityRole="switch"` on the row, with its state; the `Switch` itself is hidden from screen readers. App lock uses it too.

- **Turning on** opens the Mode screen. The switch stays off until backups are really on.
- **Turning off** (#37) happens at once, without a dialog, because nothing is lost. Snackbar: "Backups are off. The ones you have are kept."
- After turning off, "Last backup" and "Backups kept" stay visible while at least one backup exists. Mode, Recovery phrase and Export go away. If a Recovery phrase is stored, the off footer becomes: "Your recovery phrase is kept, for when you turn on encrypted backups again."

## Mode screen

Used both to turn backups on and to switch mode (#37).

```
┌─────────────────────────────────────────┐
│ ‹ Backup        Backup mode             │
│                                         │
│ ┌─────────────────────────────────────┐ │
│ │ Encrypted (recommended)           ✓ │ │  body
│ │ Only someone with your 12-word      │ │  callout, textSecondary
│ │ recovery phrase can read them. If   │ │
│ │ you lose the phrase, nobody can.    │ │
│ ├─────────────────────────────────────┤ │
│ │ Not encrypted                       │ │
│ │ No words to keep safe. Anyone who   │ │
│ │ gets a backup can read your notes.  │ │
│ └─────────────────────────────────────┘ │
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Continue                     │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

- Rows are `ChoiceRow` with a new optional `description` (checkmark on iOS, radio on Android). The description is part of the accessibility label.
- Choosing a row only selects it. Continue acts, so nobody turns on Not encrypted with a stray tap.
- **Until #36:** Encrypted is disabled (`textSecondary`, `accessibilityState.disabled`) with "Coming soon" as its description. Nothing is preselected and Continue is disabled until Not encrypted is chosen. Don't preselect the less safe mode.
- **From #36, turning on:** Encrypted is preselected, or the last mode used if backups were on before.
- **Switching (#37):** the current mode is selected and Continue is disabled until the other is chosen. Footer: "Backups you already have stay as they are."

### Continue with Not encrypted

Native dialog. This is the one dialog in the app that asks for consent rather than confirming a deletion.

> **Turn on backups without encryption?**
> Anyone with access to your iCloud/Google account can read these notes.
> [Turn on] [Cancel]

When switching from Encrypted, the title is "Switch to not encrypted?" and the button "Switch". Cancel stays on the Mode screen.

### Continue with Encrypted

- No Recovery phrase stored: opens the phrase flow ([12](./12-recovery-phrase.md)).
- One stored: reuses it, with no dialog and no flow.

### After accepting

1. Continue shows a spinner and ignores taps while the first Snapshot is made.
2. Success: back to the Backup screen, switch on, "Last backup" just now, haptic `success`. Snackbar: "Backups are on", or "New backups will be encrypted" / "New backups won't be encrypted" after a switch.
3. Failure: stay here with the error banner "Couldn't make a backup. Try again." and its Try again button, haptic `error`. **Backups stay off** (or in the old mode): a switch that says On with no backup behind it would be a false promise.

## Export backup (#38)

- Tapping makes a fresh backup in the current mode, then opens the system share sheet. While it is made, the row's value reads "Preparing…" and the row is disabled.
- It counts like any other backup: "Last backup" updates and the oldest beyond 10 goes.
- Dismissing the share sheet changes nothing else and shows no message; the app can't always tell whether it was shared.
- In Not encrypted mode the group has the footer "An exported backup isn't encrypted. Anyone who gets it can read your notes."
- Failure: snackbar "Couldn't make a backup. Try again."
- No chevron: it doesn't open a screen of ours.

## States

| State | What shows |
| --- | --- |
| Loading | Nothing for 300 ms, then the rows without values. The switch appears only once its state is known, so it never flips by itself. |
| On, last try failed (#35) | Error banner under the header, without a button: "Last backup failed, today at 14:32. It'll try again after your next note." The time is the failed try's. "Last backup" still shows the last good one. Goes away after the next good backup. |
| Off, never turned on | As drawn. No Mode, no "Last backup". |
| Turned on, app killed before the first backup finished | Backups are off. |
| Reading the backups fails | "Last backup" and "Backups kept" are left out; the rest works. |
| Large text | iOS: values move under their label. The switch keeps its size, top-aligned with a wrapped label. Descriptions wrap, never truncate. "(recommended)" stops growing at 2×, so it never breaks mid-word; the option's name and description keep growing. Above 1.3×, the checkmark or radio button lines up with the first line of the name, not the middle of the row. |

## Dates

"Last backup" is a day and a time: "Today at 14:32", "Yesterday at 09:10", then "12 Dec at 14:32" (year only if it isn't this one), from `formatDate` and `formatTime` through `backup.when`. Inside a sentence the day is lower case.

## For the developer

- **Where files go on iOS:** #34 says the app's document directory, but iOS copies `Documents` into the phone's own iCloud backup. Not encrypted Snapshots there would leave the phone, which #72 prevents for the notebook itself. Use a folder with the same exclusion, next to the notebook. Android is covered by `allowBackup: false`.
- `testID`s: `settings-backup`, `backup-switch`, `backup-mode`, `backup-last`, `backup-count`, `backup-export`, `backup-restore`, `mode-encrypted`, `mode-plain`, `mode-continue`.

## Accessibility

- Switch: "Back up this notebook, switch, off".
- "Last backup" and "Backups kept" read as "Last backup, Today at 14:32" (existing `settings.rowA11y`).
- When backups turn on, the snackbar is announced and focus returns to the switch.
