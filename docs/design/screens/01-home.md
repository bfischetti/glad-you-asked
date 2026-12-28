# 01 · Home

Route: `app/index.tsx`. The first screen on every launch. Two jobs: start writing, and see who's coming up / who you've been in touch with.

## Layout (populated)

```
┌─────────────────────────────────────────┐
│ Glad You Asked                       ⚙  │  iOS large title / Android top app bar
│                                         │
│ Upcoming                     [+ Plan]   │  heading · text button (accentText)
│ ┌─────────────────────────────────────┐ │
│ │ Today   Martín                      │ │  accentSoft bg = today
│ │ 20:00   📍 Bar Lucía                │ │
│ ├─────────────────────────────────────┤ │
│ │ Sat 28  Martín, Lucía +1            │ │
│ │ 13:30                               │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Friends                                 │  heading
│ ─────────────────────────────────────── │
│ Martín                                ▸ │  bodyStrong
│ in touch yesterday                      │  callout, textSecondary
│ ─────────────────────────────────────── │
│ Lucía Fernández-Oyarzábal             ▸ │
│ in touch 3 weeks ago                    │
│ ─────────────────────────────────────── │
│ Sam                                   ▸ │
│ no notes yet                            │
│ ─────────────────────────────────────── │
│           Show archived (2)             │  text button, centred, textSecondary
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │  ✎  Write about…                    │ │  primary, accent fill, 56
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Content and behaviour

### Top bar
- Title: "Glad You Asked". iOS: large title collapsing to inline on scroll. Android: standard top app bar.
- Right: Settings icon button (`settings-outline`, label "Settings") → Settings.

### Drafts

Shown first, above Upcoming, only when there is a **Draft** (#111). It offers to carry on with what wasn't saved; nothing opens by itself.

```
│ Continue writing                        │  heading
│ ┌─────────────────────────────────────┐ │
│ │ ✎  Martín                           │ │  bodyStrong
│ │    draft from yesterday             │ │  callout, textSecondary
│ ├─────────────────────────────────────┤ │
│ │ ✎  Ana                              │ │
│ │    draft from 3 days ago ·          │ │
│ │    editing the note from 12 Dec     │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Upcoming                     [+ Plan]   │
```

- The same card as Upcoming, on `surface`, never `accentSoft`: that means today. `create-outline` on the left in `textSecondary`, hidden from screen readers.
- One row per Draft, also when a Friend has several. Changed last first. More than 3: show 3 and "Show all (5)", which expands in place.
- First line: the Friend's name.
- Second line, "draft from {relative}": the day it was last changed, in the words of "in touch". Then what tells it apart, joined with " · ":

| Draft of | Second line |
| --- | --- |
| A Standalone note | "draft from yesterday" |
| A Standalone note, when that Friend has two such Drafts | "draft from yesterday · spoke on 12 Dec", on both rows |
| A Friend at a Meetup | "draft from yesterday · meetup on 20 Dec" |
| A Note being edited | "draft from yesterday · editing the note from 12 Dec", with the date the saved Note has |
| A run with Friends left | adds "then Lucía", "then Lucía and Sam" or "then Lucía, Sam +1" |

- **Never any of the text**: it may be Sensitive, and home is what others see over your shoulder.
- Tap → Capture with that Draft ([03](./03-capture.md)). No long-press menu.
- An Archived friend's Draft is here too, like any other.
- A Draft doesn't change the Friend's row below: "no notes yet" stays until it is saved.

### Upcoming
- Lists future Meetups, and Important dates in the next 14 days ([17](./17-important-dates.md) says how those rows look and sort). Shown only when there is at least one of either. Hidden entirely otherwise; the "Plan a meetup" action then moves to below the Friends list (see empty states).
- Heading "Upcoming" with a right-aligned text button "+ Plan" (a11y label "Plan a meetup") → Meetup create.
- Meetups sorted by start time, soonest first. Show all (they are few); if more than 5, show 5 and a "Show all (8)" text button that expands in place.
- Row left column: day label + time, tabular. Day label: "Today", "Tomorrow", then weekday + day ("Sat 28") within 7 days, then locale short date ("3 Jan"). Time in locale format (12/24 h).
- Row right column: attendee names, at most 2 then "+N" ("Martín, Lucía +1"), `bodyStrong`; place on a second line with `location-outline` if present.
- Today's rows: `accentSoft` background.
- Tap: one-Friend Meetup → that Friend's Brief. Group Meetup → Combined brief. (Same as the before notification.) Long-press / iOS context menu: "Edit meetup", "Delete meetup".
- A Meetup leaves Upcoming once its start time has passed (re-evaluated on focus and every minute while visible).

### Friends
- Heading "Friends".
- All non-archived Friends sorted by Last in touch, most recent first; Friends with no Last in touch at the bottom, alphabetically (locale-aware, accent-insensitive collation).
- Second line, in order of precedence:
  - Has Last in touch and Notes: "in touch {relative}" — "in touch today", "in touch yesterday", "in touch 4 days ago", "in touch 3 weeks ago", "in touch 2 months ago", "in touch over a year ago".
  - Has Last in touch, no Notes (only past Meetups): "in touch 3 weeks ago · no notes yet".
  - No Last in touch: "no notes yet".
- Tap → Brief.
- No search on Home in v1: "Write about…" is the search. (Revisit if lists get long.)

### Show archived
- Text button at the end of the list: "Show archived (2)". Hidden when there are no Archived friends. → Archived friends (screen 09).

### Dock
- Primary: "Write about…" → Write about… modal.

## States

### Empty: brand-new notebook (no Friends, no Meetups)

```
┌─────────────────────────────────────────┐
│ Glad You Asked                       ⚙  │
│                                         │
│                                         │
│                                         │
│        Who did you talk to lately?      │  heading, centred
│                                         │
│    Write a few lines about a friend     │  callout, textSecondary
│    while it's fresh. Next time you      │
│    see them, it'll be here.             │
│                                         │
│           Plan a meetup instead         │  text button, accentText
│                                         │
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │  ✎  Write about…                    │ │
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

The first time, the welcome screen ([16](./16-welcome.md)) comes before this.

### Drafts, but no Friends on home
Only when every Friend is archived. The Drafts section, then Show archived and "Plan a meetup". Not the text of the empty notebook.

### Friends but nothing upcoming
Upcoming section hidden. After the Friends list (and Show archived), a text button "Plan a meetup" (`calendar-outline`).

### Upcoming Meetups but no Friends with Notes
Normal layout; every Friend row says "no notes yet" (or "in touch … · no notes yet" once a Meetup has passed).

### Many Friends (50+)
Plain virtualised list (`FlatList`/`SectionList`), no index scrubber in v1. Upcoming scrolls away with the list (it's a section header, not sticky). Dock stays pinned with `dock` elevation while content is under it.

### Long and accented names
- Friend row: name wraps to 2 lines, then truncates at end. "Grandmother Wilhelmina Brennan-Ó Súilleabháin" → 2 lines.
- Draft row: the name wraps to 2 lines, then truncates at the end. The second line wraps in full.
- Upcoming row: names truncate as a whole line ("Wilhelmina Brennan-Ó Súill… +2"); "+N" never gets cut — render it as a separate non-shrinking Text.

### Loading
Nothing for 300 ms; then 3 skeleton Friend rows (`░░░░░░░░` blocks: 60% width title, 35% width second line). Dock is shown immediately.

### Error (database failed to open/read)
Replace the lists with:

> **Couldn't open your notebook.**
> Something went wrong reading your notes on this phone. They haven't been deleted.
> [Try again]

"Write about…" stays visible but disabled while in this state.

### After returning from Capture
Snackbar "Note saved" (or "2 notes saved" after a multi-Friend run). Friend rows re-sort immediately, and a Draft that was saved or discarded is gone from its section.

### Large text (200%)
Rows grow. A Draft row keeps its icon beside the first line, and both lines wrap. Upcoming row stacks day/time above names instead of side by side when the left column would exceed 35% width.

### Accessibility
A Draft row is one button: "Martín, draft from yesterday, then Lucía", hint "Continues writing". "Continue writing" is a heading.

`testID`s: `heading-drafts`, `draft-row-0`…, `show-all-drafts`.
