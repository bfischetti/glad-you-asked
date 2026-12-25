# 10 · Notifications

Local notifications scheduled when a Meetup is saved. Important dates have their own, in [17](./17-important-dates.md). Timing rules live in DECISIONS.md and `src/domain`. **No Note content, ever** — only names, times and counts.

## Copy patterns

Names: at most 2, then "+N". Times in the device's locale and 12/24 h format. Counts include Sensitive Follow-ups.

### Before (title = app name, set by the OS)

| Case | Body |
| --- | --- |
| 1 Friend, 1 Follow-up | `Seeing Martín at 20:00, 1 follow-up` |
| 1 Friend, n Follow-ups | `Seeing Martín at 20:00, 2 follow-ups` |
| 1 Friend, none | `Seeing Martín at 20:00 · nothing to follow up` |
| 2 Friends | `Seeing Martín and Lucía at 20:00, 5 follow-ups` |
| 3+ Friends | `Seeing Martín, Lucía +1 at 20:00, 5 follow-ups` |
| Meetup falls on the next calendar day (e.g. starts 00:30, reminder 22:30) | `Seeing Martín tomorrow at 00:30, 2 follow-ups` |

Punctuation follows DECISIONS.md exactly: a comma before a count, " · " before "nothing to follow up". The place is **not** included (short and private on the lock screen).

Tap → one Friend: their Brief. Group: Combined brief.

### After

| Case | Body |
| --- | --- |
| 1 Friend | `What do you remember about Martín?` |
| 2 Friends | `What do you remember about Martín and Lucía?` |
| 3+ Friends | `What do you remember about Martín, Lucía +1?` |

Tap → Capture sequence (screen 03).

### Very long names
OS truncates. Don't pre-truncate names in the string; the OS handles it per platform.

## Android channels

- Meetups: id `meetups`, name "Meetup reminders", description "Before and after a meetup you planned." Importance default (sound, no heads-up insistence).
- Important dates: id `important-dates`, name "Important dates", description "On the day, every year." Importance default.
- Small icon: monochrome app glyph; accent colour `#A84B24`.

## iOS

- No categories/actions in v1. Interruption level `active`. Thread identifier = Meetup id so before/after group together.

## Permission

- Requested when the first Meetup (screen 07) or Important date (screen 17) is saved, never at launch.
- Denied: Meetup saves; snackbar "Meetup saved. Reminders are off."; Meetup form preview and Settings show the off hint with "Open phone settings".
- No pre-permission explainer screen in v1 (the request comes right after the owner chose to plan a Meetup, so the context is clear).
