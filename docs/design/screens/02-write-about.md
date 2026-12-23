# 02 · Write about…

Route: `app/write.tsx`, presented as a modal (iOS page sheet / Android full-screen dialog). Find one or more Friends, or add a new one, set the Spoke on date, then go to Capture.

## Layout (typing, with matches)

```
┌─────────────────────────────────────────┐
│ Cancel        Write about…              │  iOS: "Cancel" text; Android: ✕ icon
│ ┌─────────────────────────────────────┐ │
│ │ 🔍 mart|                            │ │  autofocused, surfaceMuted fill
│ └─────────────────────────────────────┘ │
│ ┌─────────────────────────────────────┐ │
│ │ (✓ Lucía Fernández-Oyarzábal ✕)     │ │  picked chips (accentSoft), only if ≥1 picked
│ └─────────────────────────────────────┘ │
│ Martín                              ○   │  row; ○ = not picked
│ in touch yesterday                      │
│ ─────────────────────────────────────── │
│ Martina Ruiz                        ○   │
│ no notes yet                            │
│ ─────────────────────────────────────── │
│ 👤+ Add “mart”                           │  add row, accentText; always LAST
├─────────────────────────────────────────┤
│ Spoke on (Today ▾)        [ Write  → ]  │  keyboard accessory bar
├─────────────────────────────────────────┤
│               keyboard                  │
└─────────────────────────────────────────┘
```

## Behaviour

### Search field
- Placeholder: "Search or add a friend". Autofocused on open; keyboard up immediately.
- Matching: accent- and case-insensitive, substring on any word start first, then anywhere ("mar" → Martín, Martina, Omar). Archived friends are excluded.
- Empty query: show recent Friends (by Last in touch, top 8) under a small "Recent" label, so the common case is one tap.
- Results ordered: word-start matches first, then other matches; within each, by Last in touch (most recent first), ties by name.

### Add row
- `Add “{query}”` is always the last row, **below** all matches (to discourage duplicates), whenever the trimmed query is non-empty.
- If the query exactly equals (accent/case-insensitive) an existing Friend's name, the row reads `Add another “{query}”`: two Friends can share a name.
- If the query exactly equals an **Archived** friend's name, a row `“Martín” is archived · Unarchive` appears between the matches and the add row. Tapping it unarchives and picks them. Archived friends that match only in part stay hidden.
- Tapping Add creates the Friend immediately (name trimmed, internal whitespace collapsed), picks them, clears the query, keeps focus.

### Picking
- Tap a row toggles picked (○ → filled `checkmark-circle` in `accent`). Haptic `selection`.
- Picking clears the query (ready to search the next Friend) and adds a chip to the picked strip. Chip ✕ unpicks.
- Order of picks = order of Capture screens.
- No limit, but more than 6 is unusual; no special handling.

### Spoke on
- Chip in the accessory bar: "Spoke on Today ▾". Tapping opens the native date picker (iOS: inline calendar in a sheet; Android: Material date dialog). **Dates only, no time.**
- Allowed range: any past date up to today. Future dates disabled (Meetups cover the future).
- Labels: "Today", "Yesterday", then locale medium date ("12 Dec", "12 Dec 2025" if not this year).
- Shared by all picked Friends' Notes in this run.

### Primary action
- "Write →" in the accessory bar (and in the dock when the keyboard is hidden). Disabled until ≥1 Friend is picked.
- With one Friend: label "Write". With several: "Write (3)".
- Shortcut (nothing picked yet): the keyboard's return key picks and continues when the only match is a Friend with exactly the typed name, or adds the Friend when the add row is the only row. With nothing typed and nothing picked, return does nothing.
- → Capture for the first picked Friend.

### Cancel
- If nothing picked and no Friend was added: close silently.
- If a Friend was added during this visit, they stay (they're real Friends now, with "no notes yet"). No confirm.

### From the Brief ("Add note")
This screen is skipped; Capture opens with that Friend and Spoke on = today (editable on Capture).

## States

| State | What shows |
| --- | --- |
| No Friends at all, empty query | Helper text centred: "Type a name to add your first friend." |
| Query, no matches | Only the Add row. |
| Query exactly equals one Friend's name | That Friend's row, then `Add another “{query}”`. |
| Query exactly equals an Archived friend's name | Any matches, then `“{name}” is archived · Unarchive`, then `Add another “{query}”`. |
| Long name in a row | Wrap to 2 lines, then truncate. In a picked chip: truncate at 16 characters with `…`; full name in a11y label. |
| Accented query ("lucia") | Finds "Lucía". Highlight is not required in v1. |
| Many picked (5+) | Picked strip scrolls horizontally. |
| Error creating a Friend | Inline banner: "Couldn't add {name}. Try again." Query is kept. |
| Large text | Accessory bar wraps: Spoke on chip on its own line above the button. |
