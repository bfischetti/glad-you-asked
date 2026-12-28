# 09 · Rename, archive, delete, archived friends

Friend lifecycle actions from the Brief's ⋯ menu, and the Archived friends list.

## Rename (sheet)

```
┌─────────────────────────────────────────┐
│ Cancel       Rename friend        Save  │
│ ┌─────────────────────────────────────┐ │
│ │ Martín|                             │ │  prefilled, text selected, autofocus
│ └─────────────────────────────────────┘ │
├─────────────────────────────────────────┤
│               keyboard                  │
```

- Save disabled when empty or unchanged. Return saves.
- If the new name equals (accent/case-insensitive) another Friend's name: footnote warning in `textSecondary` (not blocking): "You already have a friend called Martín. Names can repeat; there's no merge." Save still allowed.

## Archive

- ⋯ → "Archive" runs immediately, no dialog (it's reversible). Go back to Home; snackbar "Martín archived" [Undo].
- Archived friends are hidden from Home and from "Write about…" / Meetup search. Their Notes are kept.
- Archiving a Friend in an upcoming Meetup: allowed; they stay on that Meetup.
- Their Important dates leave Home and give no reminders until they are unarchived ([17](./17-important-dates.md)).
- On the Brief of an Archived friend, ⋯ shows "Unarchive" instead.

## Delete

⋯ → "Delete" (`danger`). Haptic `warning`. Native destructive confirm:

| Case | Title | Message |
| --- | --- | --- |
| 0 Notes, no Important dates | "Delete Martín?" | "This can't be undone." |
| 0 Notes, with Important dates | "Delete Martín?" | "Their relations, important dates and follow-ups go too. This can't be undone." |
| 1 Note | "Delete Martín and 1 note?" | "Their relations, important dates and follow-ups go too. This can't be undone." |
| n Notes | "Delete Martín and 14 notes?" | "Their relations, important dates and follow-ups go too. This can't be undone." |
| In upcoming Meetups (adds a line) | — | "They'll be removed from 2 upcoming meetups." |
| With Drafts of any kind (adds a line) | — | "Your draft about them goes too." or "Your 2 drafts about them go too." |

Buttons: [Delete] (destructive) / [Cancel] (default). The message doesn't mention Archive; it sits right above Delete in the menu.

After delete: back to Home, snackbar "Martín deleted" (no Undo). Meetups left without attendees disappear with their reminders.

## Archived friends

Route: `app/archived.tsx`, pushed from "Show archived (n)" on Home.

```
┌─────────────────────────────────────────┐
│ ‹ Home                                  │
│ Archived friends                        │
│                                         │
│ Lucas                       [Unarchive] │  row → Brief; button unarchives in place
│ in touch 8 months ago                   │
│ ─────────────────────────────────────── │
│ Wilhelmina Brennan-Ó        [Unarchive] │
│ Súilleabháin                            │
│ no notes yet                            │
│                                         │
│ Archived friends don't show on Home or  │  footnote, textSecondary
│ when you search to write.               │
└─────────────────────────────────────────┘
```

- Sorted like Home (Last in touch).
- Unarchive: row leaves this list; snackbar "Lucas is back on Home" [Undo].
- Empty (last one unarchived): "No archived friends." and the screen stays until back.
