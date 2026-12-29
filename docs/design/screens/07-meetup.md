# 07 · Meetup create / edit / delete

Route: `app/meetup/new.tsx` and `app/meetup/[id]/edit.tsx`, both modal. A Meetup is a future time with one or more Friends and an optional place. It exists to trigger the before/after notifications.

## Layout (create)

```
┌─────────────────────────────────────────┐
│ Cancel        Plan a meetup             │
│                                         │
│ With                                    │  label
│ (Martín ✕)(Lucía Fernández… ✕)          │  picked chips, accentSoft
│ ┌─────────────────────────────────────┐ │
│ │ 🔍 Add a friend                     │ │  same search + Add “…” as Write about…
│ └─────────────────────────────────────┘ │
│                                         │
│ When                                    │
│ ┌──────────────────┐ ┌────────────────┐ │
│ │ Sat 28 Dec    ▾  │ │ 20:00       ▾  │ │  native date / time pickers
│ └──────────────────┘ └────────────────┘ │
│                                         │
│ Where (optional)                        │
│ ┌─────────────────────────────────────┐ │
│ │ Bar Lucía                           │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ 🔔 Reminder at 18:00 · Note prompt 23:00 │  footnote, textSecondary; live preview
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Save meetup                  │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Behaviour

### With
- Search field identical to "Write about…" (accent-insensitive, Add “…” row last, archived excluded) but results appear in a dropdown list under the field while typing.
- Rows have ○ on the right, a filled `checkmark-circle` in `accent` once picked; tapping again unpicks. Tapping a result picks that Friend, clears the query and keeps the field focused, ready for the next. Haptic `selection`. Add creates the Friend and picks them; the row for an Archived friend unarchives and picks them.
- The keyboard's return key works in the same cases as in "Write about…" ([02](./02-write-about.md)), but picks the Friend.
- Picked Friends as removable chips in pick order (= order of the Combined brief and the after sequence). A chip's name is cut at 16 characters with `…`, with the full name in its a11y label.
- Opened from a Brief (future: "Plan a meetup with Martín") the Friend is pre-picked. In M1 the only way in is from Home.

### When
- Default: today, next full hour + 1 (e.g. 17:20 → 19:00). If that's past 22:00, tomorrow 19:00.
- Date and time via native pickers; time follows the device's 12/24 h setting.
- **Past times are not allowed.** If the chosen date+time is not in the future, the time field shows `danger` outline and the footnote "Meetups are for the future. To write about a past conversation, use Write about… on Home." Save disabled.

### Where
- Free text, one line, optional. Placeholder "Bar, park, video call…".

### Reminder preview
- Footnote computed from the domain notification rules and current Settings, e.g. "Reminder at 18:00 · Note prompt at 23:00", or "Reminder at 09:00 · Note prompt tomorrow at 09:00". "Tomorrow" is counted from today; for a Meetup on another day it's the date: "Note prompt on 29 Dec at 09:00". If the before time has already passed: "No reminder (too soon) · Note prompt at 23:00".
- If notification permission was denied: replace with "🔕 Reminders are off for this app. You can turn them on in your phone's settings." (`notifications-off-outline`).

### Save
- Disabled until ≥1 Friend and a future time.
- First ever Meetup save → request notification permission (OS dialog). Whatever the answer, the Meetup saves. If denied, the Home snackbar says "Meetup saved. Reminders are off." instead of "Meetup saved".
- → back to Home; the new row appears in Upcoming.

## Edit
- Same form, title "Edit meetup", prefilled. Button "Save changes". Saving reschedules both notifications.
- Removing a Friend who has a Note for this Meetup: on save, confirm "Martín's note will be kept as a standalone note." [Save] / [Cancel]. (ADR-0001: their Note keeps the Meetup's date.)
- Editing a Meetup whose time has passed is not offered (it's gone from Upcoming); if reached via a stale link, show "This meetup has already happened." [Go home].
- Bottom of form, above dock: "Delete meetup" text button in `danger`.

## Delete

Native destructive confirm:

| Case | Title | Message | Buttons |
| --- | --- | --- | --- |
| No Notes | "Delete this meetup?" | "Its reminders will be cancelled." | [Delete] [Cancel] |
| 1 Note | "Delete this meetup?" | "1 note will be kept as a standalone note." | [Delete] [Cancel] |
| n Notes | "Delete this meetup?" | "{n} notes will be kept as standalone notes." | [Delete] [Cancel] |

Then back to Home, snackbar "Meetup deleted". (No Undo: notifications were cancelled; recreating is easy.)

## States

| State | What shows |
| --- | --- |
| No Friends exist yet | Search field with helper "Type a name to add a friend." |
| Many attendees (6+) | Chips wrap to multiple lines. |
| Long / accented names | Chips truncate at 16 chars; full name in a11y label. |
| Past time picked | As above: danger outline, explanation, Save disabled. |
| Permission denied | Preview footnote replaced as above. |
| Save fails | Banner "Couldn't save this meetup. Try again." Form kept. |
| Scheduling fails but save works | Snackbar "Meetup saved, but its reminders couldn't be set." |
