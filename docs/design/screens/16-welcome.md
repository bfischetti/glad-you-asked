# 16 · Welcome

Issue #135. The first thing a new owner sees: what the app is called and what it's for, once. It has no route: `app/index.tsx` draws it in Home's place (`src/ui/Welcome.tsx`), so Home can't flash by.

## Layout

```
┌─────────────────────────────────────────┐
│                                         │
│                                         │
│ Glad You Asked                          │  largeTitle
│ Write down what your friends tell you,  │  body, textSecondary
│ and read it before you see them again.  │
│                                         │
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Get started                  │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

That is all of it: the name, one line, one button.

## Behaviour

- **Get started** → Home's empty state. No tour, no permission requests.
- **Shown once.** After Get started it never comes back, also after a restore from Settings or when every Friend is deleted.
- Never shown to someone who already has Friends, or who answered the earlier first launch screen, for instance after an update.
- Leaving without tapping (closing the app, Android's back) answers nothing: it is there again next time.
- **No Restore here** (owner, 2026-12-25). Restoring starts from Settings → Backup → Restore from backup ([13](./13-restore.md)), which works with backups off and an empty notebook.
- **No line about where notes are kept or accounts.** The owner will review it later, so remove the string too.
- **Reinstalling on iOS:** any Recovery phrase or key left in the Keychain by a deleted install is cleared when Get started is tapped, before the answer is stored and Home opens. **Nothing is cleared if the notebook has a phrase in use or being set up**, also when backups are off, because it still opens the older ones. This screen can come back (see States), and must not delete that phrase ([12](./12-recovery-phrase.md)).

## States

| State | What shows |
| --- | --- |
| Large text | The text scrolls above the dock. |
| The answer can't be stored | As today: Home opens anyway, and this screen comes back next time while the notebook is empty. |

## Accessibility

- The name is a header. Reading order: name, line, button.

## For the developer and QA

- `testID`: `welcome-start` stays. `welcome-restore` goes.
- `e2e/subflows/start-fresh.yaml` becomes "Get started". `e2e/restore.yaml` opens Restore from Settings.
