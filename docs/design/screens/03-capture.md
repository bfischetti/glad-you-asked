# 03 · Capture

Route: `app/capture.tsx` (params: friend ids in order, Spoke on date or Meetup id, optional note id for edit mode). Writing the Bullets of one Note for one Friend. Used from "Write about…", from the Brief's "Add note", from a Note's "Edit", and from the after notification (one screen per attendee).

## Layout (writing, sequence of 3)

```
┌─────────────────────────────────────────┐
│ Cancel           1 of 3           Skip  │  sequence only: counter + Skip
│                                         │
│ What do you remember                    │  callout, textSecondary
│ about Martín?                           │  title (name in text colour)
│ Spoke on (Today ▾)                      │  chip; read-only for Meetup notes
│                                         │
│ •  Started at the new job, likes team   │  body; each bullet a multiline TextInput
│ •  #followup ask how the apartment      │  tags tinted inline where feasible
│    search went                          │
│ •  Mum's surgery next week #family      │
│ •  |                                    │  cursor on the new bullet
│                                         │
├─────────────────────────────────────────┤
│ (#followup)(#sensitive)(#call)(#family ›│ [Save] │  accessory bar
├─────────────────────────────────────────┤
│               keyboard                  │
└─────────────────────────────────────────┘
```

Last screen of a sequence: the button reads "Save". Earlier screens: "Next" (saves this Note, then goes to the next Friend). Single Friend: "Save".

## Header

- Left: iOS "Cancel" / Android ✕. See "Leaving" below.
- Centre: "1 of 3" only in a sequence (a11y: "Friend 1 of 3").
- Right: "Skip" only in a sequence. Goes to the next Friend without saving (or closes after the last). With unsaved text or changes it asks first; see "Leaving".

## Prompt and date

- Prompt: "What do you remember about {name}?" (two lines as above when it wraps; the name may wrap freely).
- Edit mode prompt: "{name}" as title, no question.
- Spoke on chip:
  - Standalone note: "Spoke on Today ▾" → date picker (past dates up to today). In a "Write about…" sequence, changing it on any screen changes it for the remaining screens of that run, and the chip says so with a footnote: "Applies to all 3 notes". Not for a Friend with an earlier Draft; see "Drafts".
  - Meetup note (from after notification): "Spoke on Sat 28 Dec" without ▾; not editable here (the Meetup owns the date).
  - Edit mode: editable for Standalone notes; read-only for Meetup notes.

## Bullets

- Starts with one empty bullet, focused, keyboard up.
- **Return** creates a new bullet below and moves focus there. (Return in the middle of a bullet splits it at the cursor.)
- **Backspace on an empty bullet** removes it and moves focus to the end of the previous one. Backspace at the start of a non-empty bullet merges it into the previous.
- No reordering in v1.
- Text is free; the `#word` tags inside it are the only structure. Tags are re-parsed on save (domain rule), so the editor never stores tag state separately.
- Inline tag tint (nice to have): `#followup` in `followup`, `#sensitive` in `sensitive`, others in `tagText`. If styled TextInput children prove flaky on either platform, plain text is acceptable.
- Placeholder on the first empty bullet only: "What did you talk about?"

## Tag chips (accessory bar)

- Order: `#followup`, `#sensitive` (in their colour roles), then the owner's most-used free-form tags (up to 8, by use count, ties alphabetical).
- Tap inserts the tag at the cursor in the focused bullet, with a space before if needed and a trailing space. If the bullet already contains that tag, tapping does nothing (and the chip shows selected for the focused bullet).
- Scrolls horizontally; the Save/Next button is fixed at the right and never scrolls away.
- Haptic `selection`.

## Saving

- Empty bullets (after trim) are dropped. If no bullets remain, **nothing is saved** and it counts as a skip (no error, no toast).
- Save is optimistic: dismiss/advance immediately, write in the background. Haptic `success`.
- Done: return to where the run started (Home, Brief, or wherever the notification landed). Snackbar: "Note saved", or "{n} notes saved" for a sequence (only counting non-empty Notes). If every screen was skipped/empty: no snackbar.
- Edit mode: Save writes changes; removing all bullets is not a delete. If all bullets are removed, the button becomes "Delete note" (`danger`) and asks: "Delete this note? Its follow-ups go too." [Delete] [Cancel].

## Leaving

- Cancel with no typed text, or no changes when editing: close silently. In a sequence, this ends the run; Notes already saved stay saved.
- Cancel with typed text: confirm "Discard this note?" — [Discard] (destructive) / [Keep writing]. When editing with changes: "Discard changes?", same buttons. Discard removes the Draft.
- **Still open (#147):** whether Cancel also offers to keep the Draft. The owner decides; until then don't build a change to Cancel.
- Skip with unsaved text or changes asks "Discard this note?" (or "Discard changes?") — [Discard] / [Keep writing]. Discard goes on to the next Friend. It also asks on an earlier Draft that wasn't touched, as skipping removes it.
- Android system back = Cancel.
- App in the background, closed, killed or restarted: the text stays as a Draft.

## Drafts

Issue #111. The rules are in DECISIONS.md, "Drafts": what counts as one, what it belongs to, and when it goes away. This is what the owner sees.

**While writing:** nothing. There is no "Saving…" and no "Draft saved": it would only distract. If keeping the Draft fails, nothing is shown either; Save says so if it fails too.

**Opened with a Draft**, from home or any other way: the same screen, with its Bullets, its Spoke on date, and the cursor at the end of the last Bullet with the keyboard up. A footnote in `textSecondary` under the Spoke on chip says where the text comes from:

| Case | Footnote |
| --- | --- |
| Any Draft | "Draft from yesterday" |
| The date in Write about… differs from the Draft's, also an untouched "Today" | "Draft from yesterday. It keeps its own date." |

- The day is the one it was last changed before opening. The footnote stays as it is while the screen is open.
- The chip shows the Draft's real date: a Draft started yesterday with "Today" says "Spoke on Yesterday". It can be changed as usual. For a Meetup it is the Meetup's date, read-only, and follows the Meetup if that is moved.
- An edit whose text was all cleared opens with one empty Bullet and "Delete note", as it was left.

**A Draft from before the run**, opened on its Friend's screen in a new run:

- Its date is its own. Changing it doesn't change the other Notes, and changing theirs doesn't change it.
- "Applies to all 3 notes" is shown on the first screen **without** an earlier Draft. If some Friends have one, it says "Applies to 2 of 3 notes". If only one Friend has none, it isn't shown.

**Continuing a run from home:** opens at the Friend it stopped at and goes on with those that were left. The counter goes on too: "2 of 3", then "3 of 3". The snackbar at the end counts only the Notes saved since continuing.

- **The run keeps the shared Spoke on date it had when it stopped, never today.** Started on Monday with "Today" and continued on Tuesday, the Friends that were left get Monday too: the chip says "Spoke on Yesterday". It can be changed as usual.
- The Draft it stopped at was started in this run, so it shares that date: changing it there changes the Notes after it. Unless it was a Draft from before the run, which keeps its own.
- The footnote under the chip is on the first screen that shares the date, and counts only the Notes that change with it: "Applies to 2 of 3 notes", or "Applies to all 3 notes" if it stopped at the first Friend. If that is only one, it isn't shown. It comes below "Draft from yesterday" when both are there.
- For a Meetup the date is the Meetup's, as always.
- A Friend who was deleted meanwhile, or removed from the Meetup, is left out and the total goes down. An Archived friend stays.
- If the Draft's Meetup is deleted, or its Friend is removed from it, the run ends: it is just that one Note.
- A run stopped at a Friend with nothing typed leaves no Draft, so there is nothing to continue. Notes already saved stay.
- Opened any other way, there is no counter and no Skip, unless it is part of a new run.

## Per-attendee sequence (after notification)

- Order = order attendees were added to the Meetup.
- Each screen as above with the Meetup's date.
- Friends who already have a Note for this Meetup open that Note in edit mode instead (at most one Note per Friend per Meetup).
- Quitting midway keeps what's saved; there's no later reminder.
- If a Friend was removed from the Meetup or deleted after the notification fired, skip them silently.

## States

| State | What shows |
| --- | --- |
| Long text in a bullet | Bullet grows; the list scrolls; the focused bullet is kept above the accessory bar. |
| Many bullets (30+) | Plain scroll; no virtualisation needed. |
| Long / accented name | Prompt wraps; no truncation. |
| No free-form tags yet | Only the two fixed chips. |
| Opening a Draft takes over 300 ms | Skeleton rows, as for a Note being edited. Never an empty Note first: typing in it would replace the Draft. |
| A Draft can't be read | "Couldn't open your notebook." [Try again], as for a Note being edited. |
| Save fails | Stay on screen (no dismissal), error banner "Couldn't save this note. Your text is still here." [Try again]. Haptic `error`. |
| Opened from notification while App lock is on (M2) | Unlock first, then this screen. |
| Large text | Prompt, footnotes and bullets scale and wrap; chips cap at their multiplier; accessory bar stays one row and scrolls. |

## For the developer and QA

- Write the Draft at most a second after the last change, and at once when the app goes to the background or another screen covers it. Never on every key.
- Remove the Draft in the same transaction that saves the Note. Otherwise a crash in between offers a Note that is already saved.
- If the Draft is already open in Capture, a second way in (such as tapping the after notification) shows that one, not a copy.
- Keep a run's shared date with the run. The Draft it stopped at can have another one, if it is from before the run.
- An edit's Draft must remember which saved Bullet each line was, or saving would lose their Done state.
- The dates in "draft from" are days in the phone's timezone, with the strings of "in touch": Hermes has no `Intl.RelativeTimeFormat`.
- `testID`: `capture-draft-from`.
