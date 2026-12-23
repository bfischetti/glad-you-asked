# 05 · Combined brief

Route: `app/meetup/[id]/brief.tsx`. For a group Meetup: one scrolling screen with each attendee's open Follow-ups and Situations. Opened from a group before notification or a group row in Upcoming. A one-Friend Meetup never shows this; it goes straight to the Brief.

## Layout

```
┌─────────────────────────────────────────┐
│ ‹ Home                               ⋯  │  ⋯ = Edit meetup, Delete meetup
│ Today, 20:00                            │  title (day + time, locale)
│ 📍 Bar Lucía                            │  callout, only if place
│                                         │
│ Martín                         Brief ▸  │  heading; whole header row → Brief
│ 💬 ☐  Ask how the apartment search went │
│ 💬 ☐ ✋ Ask about the IVF results        │
│ 🍃 ☐  Mum's surgery next week           │
│ ─────────────────────────────────────── │
│ Lucía Fernández-Oyarzábal      Brief ▸  │
│ 💬 ☐  Did the visa come through?        │
│ ─────────────────────────────────────── │
│ Sam                            Brief ▸  │
│ Nothing to follow up.                   │  textSecondary
│                                         │
└─────────────────────────────────────────┘
```

## Behaviour
- Title: Meetup day + time ("Today, 20:00", "Sat 28 Dec, 13:30"), then place.
- One section per attendee in the order they were added.
- Section header: Friend name (`heading`) and a trailing "Brief ▸" affordance; the whole header row (≥48) opens that Friend's full Brief.
- Order: open Follow-ups first, then open Situations, each with its section icon at 18 (`chatbubble-ellipses-outline` / `leaf-outline`) so the two stay distinct without sub-headings. A11y label prefix "Follow-up:" / "Situation:".
- Same Checkbox row behaviour as the Brief (tick, linger, snackbar Undo, Sensitive marker, fading with "from 4 Jul" date line).
- Date lines are **hidden** here except for faded Follow-ups, to keep it condensed.
- No Relations, no Notes, no tag filter.
- No dock: there's nothing to write before the Meetup.
- ⋯: "Edit meetup", "Delete meetup" (screen 07).

## States

| State | What shows |
| --- | --- |
| An attendee with nothing open | "Nothing to follow up." under their name. |
| Nobody has anything open | All sections show that line; no special empty state. |
| Many Follow-ups and Situations for one Friend (10+) | Show all. |
| Long / accented name | Wraps; "Brief ▸" stays right-aligned on the first line. |
| Meetup deleted (stale notification) | "This meetup was deleted." [Go home]. |
| Meetup has passed | Still viewable (opened from an old notification); title shows the past date. |
| Attendee archived | Shown as normal, with "archived" in `textSecondary` after the name. |
