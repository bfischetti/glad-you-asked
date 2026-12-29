# 02 · Write about…

Route: `app/write.tsx`, presented as a modal (iOS page sheet / Android full-screen dialog). Find a Friend, or add a new one, and start writing about them. **One Friend at a time** (#149): writing about several in a row happens only after a group Meetup ([03](./03-capture.md)).

## Layout (typing, with matches)

```
┌─────────────────────────────────────────┐
│ Cancel        Write about…              │  iOS: "Cancel" text; Android: ✕ icon
│ ┌─────────────────────────────────────┐ │
│ │ 🔍 mart|                            │ │  autofocused, surfaceMuted fill
│ └─────────────────────────────────────┘ │
│ Martín                                  │  row; tap → Capture
│ in touch yesterday                      │
│ ─────────────────────────────────────── │
│ Martina Ruiz                            │
│ no notes yet                            │
│ ─────────────────────────────────────── │
│ 👤+ Add “mart”                           │  add row, accentText; always LAST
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
- If the query exactly equals an **Archived** friend's name, a row `“Martín” is archived · Unarchive` appears between the matches and the add row. Tapping it unarchives them and opens Capture. Archived friends that match only in part stay hidden.
- Tapping Add creates the Friend immediately (name trimmed, internal whitespace collapsed) and opens Capture.

### Opening Capture
- Tap a row: Capture opens for that Friend at once. No second tap, no check mark. Haptic `selection`.
- The keyboard's return key does the same when the only match is a Friend with exactly the typed name, and adds the Friend when the add row is the only row. In any other case it does nothing.
- The first tap or return counts. Until Capture is open the rows do nothing more, so a double tap never opens it twice or adds a Friend twice.
- The Spoke on date is set in Capture, today by default.
- If that Friend has a Draft of a Standalone note, Capture opens with it.

### Coming back
- Leaving Capture with nothing unsaved, or with a Draft that wasn't changed, comes back here, also when text was typed and deleted again, or only the date was changed, with the search as it was: same query, field focused, keyboard up. A wrong tap costs nothing.
- After saving a Note, keeping it as a Draft or discarding it, both close and Home shows.

### Cancel
- Closes silently, to Home. A Friend added during this visit stays (they're a real Friend now, with "no notes yet"). No confirm.

### From the Brief ("Add note")
This screen is skipped; Capture opens with that Friend.

## States

| State | What shows |
| --- | --- |
| No Friends at all, empty query | Helper text centred: "Type a name to add your first friend." |
| Query, no matches | Only the Add row. |
| Query exactly equals one Friend's name | That Friend's row, then `Add another “{query}”`. |
| Query exactly equals an Archived friend's name | Any matches, then `“{name}” is archived · Unarchive`, then `Add another “{query}”`. |
| Long name in a row | Wrap to 2 lines, then truncate. |
| Accented query ("lucia") | Finds "Lucía". Highlight is not required in v1. |
| Error creating a Friend | Inline banner: "Couldn't add {name}. Try again." Query is kept. |
| Large text | Rows grow and names wrap; the list scrolls under the search field. |
