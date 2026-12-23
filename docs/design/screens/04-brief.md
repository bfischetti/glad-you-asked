# 04 · Brief

Route: `app/friend/[id].tsx`. A Friend's page, read in the minute before you see them. Order is fixed by the spec: open Follow-ups, open Situations, Relations, recent Notes.

## Layout (populated)

```
┌─────────────────────────────────────────┐
│ ‹ Home                               ⋯  │  ⋯ = Rename, Archive, Delete
│ Martín                                  │  title
│ in touch yesterday                      │  callout, textSecondary
│                                         │
│ 💬 Follow-ups                       3   │  heading + count (footnote)
│ ☐  Ask how the apartment search went    │
│    12 Dec                               │
│ ☐ ✋ Ask about the IVF results           │  Sensitive marker
│    2 Dec                                │
│ ☐  Did he send the novel to agents?     │  textFaded
│    from 4 Jul                           │  faded: older than 90 days
│                                         │
│ 🍃 Situations                       1   │
│ ☐  Mum's surgery next week              │
│    12 Dec                               │
│                                         │
│ 👥 Relations                   [+ Add]  │
│ Sofía · daughter                        │  bodyStrong · callout
│ born 2022                               │  callout, textSecondary
│ ─────────────────────────────────────── │
│ Ana · partner                           │
│                                         │
│ 📄 Notes                                │
│ (All)(#call)(#work)                     │  filter chips; only if free-form tags exist
│ ┌─────────────────────────────────────┐ │
│ │ Spoke on 12 Dec                  ⋯  │ │  footnote; ⋯ = Edit, Delete
│ │ •  Started at the new job           │ │
│ │ ☐  Ask how the apartment search went│ │
│ │ ☐  Mum's surgery next week          │ │
│ │ ☑  ~~Tell him about Lisbon~~        │ │  Done: struck, textSecondary
│ │    done 3 Jan                       │ │
│ └─────────────────────────────────────┘ │
│ ┌─────────────────────────────────────┐ │
│ │ Spoke on 2 Dec · Dinner at Lucía's  │ │  Meetup note: + place if any
│ │ …                                   │ │
│ └─────────────────────────────────────┘ │
│           Show more notes               │  text button
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │  ✎  Add note                        │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Header
- Back (native). Title = Friend name (wraps freely). Subtitle: same "in touch …" / "no notes yet" line as the Home row.
- Overflow ⋯: "Rename", "Archive", "Delete" (Delete in `danger`). See screen 09.

## Follow-ups
- Heading "Follow-ups" with `chatbubble-ellipses-outline` and the open count.
- All **Open** Follow-ups (bullets tagged `#followup`, including those also tagged `#situation`), newest Spoke on first.
- Each a Checkbox row (DESIGN.md §9): text with fixed tags hidden, free-form tags tinted, date line = the Note's Spoke on date ("12 Dec").
- **Faded** when the Note's Spoke on is more than 90 days ago: `textFaded` text, date line "from 4 Jul". Sorted with the rest (by date, so they naturally sink to the bottom).
- **Sensitive**: `hand-left-outline` marker before text.
- Tick → linger 600 ms struck through → collapse out. Snackbar "Follow-up done" [Undo].
- Long-press → scrolls to and highlights the source Note (expanding "show more" if needed).
- Empty: section stays with a one-line `textSecondary` "Nothing to follow up." (So the owner knows it's checked, not missing.)

## Situations
- Same as Follow-ups, `leaf-outline`, "Situations", only bullets tagged `#situation` and not `#followup`. Situations don't fade.
- Tick snackbar: "Situation marked over" [Undo].
- Empty: "Nothing ongoing."

## Relations
- Heading "Relations" with `people-outline` and a "+ Add" text button (a11y "Add relation") → Relation edit sheet (screen 06).
- Rows: "{name} · {relation}" and the note on a second line. Either relation or note may be empty: omit the " · " / second line.
- Tap a row → Relation edit sheet for it.
- Sorted in the order added.
- Empty: "No relations yet. Add the people in {name}'s life you want to remember." with the "+ Add" button still in the heading.

## Notes
- Heading "Notes", `document-text-outline`.
- Tag filter chips row: "All" + every free-form tag used in this Friend's Notes, by use count. Only shown when at least one free-form tag exists. Selecting a tag shows only Notes containing a bullet with that tag (whole Note shown, matching bullets not highlighted in v1). One filter at a time. Filter applies to Notes only, not the open lists above.
- Each Note is a card (`surface`, `border`, `radius.md`):
  - Header: "Spoke on 12 Dec" (locale date; add year if not this year), plus " · {place}" for Meetup notes with a place. ⋯ menu: "Edit note" → Capture edit mode; "Delete note" → confirm "Delete this note? Its follow-ups and situations go too." [Delete].
  - Bullets in order. Follow-up/Situation bullets show their checkbox (tickable here too). Done ones struck through with "done 3 Jan". Sensitive ones with the marker.
- Newest Spoke on first. First 3 in full; then "Show more notes" loads 10 more each tap. Hidden when there are no more.
- Empty (no Notes): "No notes about {name} yet." `textSecondary`. The dock's "Add note" is the action.
- Filtered to nothing: "No notes tagged #call." with "Show all" text button.

## Dock
- "Add note" → Capture with this Friend, Spoke on = today.

## States

| State | What shows |
| --- | --- |
| Brand-new Friend (no Notes, no Relations) | Follow-ups "Nothing to follow up.", Situations "Nothing ongoing.", Relations empty prompt, Notes "No notes about Sam yet." Subtitle "no notes yet". |
| Many open Follow-ups (15+) | Show all; no collapse. This is the screen's purpose. |
| Long bullet text | Wraps; never truncated. |
| Long / accented name | Title wraps over 2–3 lines; back label truncates natively. |
| Loading | Title renders immediately (passed from the previous screen); sections show skeletons after 300 ms. |
| Friend not found (deleted from another flow, stale deep link) | "This friend isn't in your notebook any more." [Go home]. |
| Error reading | Error banner "Couldn't load {name}'s brief." [Try again]. |
| Archived friend | Banner under header: "{name} is archived." [Unarchive]. Everything else works. |
| Tick fails to save | The checkbox reverts; snackbar "Couldn't update. Try again." |
