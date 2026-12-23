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
│ •  Mum's surgery next week #situation   │
│ •  |                                    │  cursor on the new bullet
│                                         │
├─────────────────────────────────────────┤
│ (#followup)(#situation)(#sensitive)(#ca›│ [Save] │  accessory bar
├─────────────────────────────────────────┤
│               keyboard                  │
└─────────────────────────────────────────┘
```

Last screen of a sequence: the button reads "Save". Earlier screens: "Next" (saves this Note, then goes to the next Friend). Single Friend: "Save".

## Header

- Left: iOS "Cancel" / Android ✕. See "Leaving" below.
- Centre: "1 of 3" only in a sequence (a11y: "Friend 1 of 3").
- Right: "Skip" only in a sequence. Skips this Friend without saving and goes to the next (or closes after the last).

## Prompt and date

- Prompt: "What do you remember about {name}?" (two lines as above when it wraps; the name may wrap freely).
- Edit mode prompt: "{name}" as title, no question.
- Spoke on chip:
  - Standalone note: "Spoke on Today ▾" → date picker (past dates up to today). In a "Write about…" sequence, changing it on any screen changes it for the remaining screens of that run, and the chip says so with a footnote: "Applies to all 3 notes".
  - Meetup note (from after notification): "Spoke on Sat 28 Dec" without ▾; not editable here (the Meetup owns the date).
  - Edit mode: editable for Standalone notes; read-only for Meetup notes.

## Bullets

- Starts with one empty bullet, focused, keyboard up.
- **Return** creates a new bullet below and moves focus there. (Return in the middle of a bullet splits it at the cursor.)
- **Backspace on an empty bullet** removes it and moves focus to the end of the previous one. Backspace at the start of a non-empty bullet merges it into the previous.
- No reordering in v1.
- Text is free; the `#word` tags inside it are the only structure. Tags are re-parsed on save (domain rule), so the editor never stores tag state separately.
- Inline tag tint (nice to have): `#followup` in `followup`, `#situation` in `situation`, `#sensitive` in `sensitive`, others in `tagText`. If styled TextInput children prove flaky on either platform, plain text is acceptable.
- Placeholder on the first empty bullet only: "What did you talk about?"

## Tag chips (accessory bar)

- Order: `#followup`, `#situation`, `#sensitive` (in their colour roles), then the owner's most-used free-form tags (up to 8, by use count, ties alphabetical).
- Tap inserts the tag at the cursor in the focused bullet, with a space before if needed and a trailing space. If the bullet already contains that tag, tapping does nothing (and the chip shows selected for the focused bullet).
- Scrolls horizontally; the Save/Next button is fixed at the right and never scrolls away.
- Haptic `selection`.

## Saving

- Empty bullets (after trim) are dropped. If no bullets remain, **nothing is saved** and it counts as a skip (no error, no toast).
- Save is optimistic: dismiss/advance immediately, write in the background. Haptic `success`.
- Done: return to where the run started (Home, Brief, or wherever the notification landed). Snackbar: "Note saved", or "{n} notes saved" for a sequence (only counting non-empty Notes). If every screen was skipped/empty: no snackbar.
- Edit mode: Save writes changes; removing all bullets is not a delete. If all bullets are removed, the button becomes "Delete note" (`danger`) and asks: "Delete this note? Its follow-ups and situations go too." [Delete] [Cancel].

## Leaving

- Cancel with no typed text: close silently. In a sequence, this ends the run; Notes already saved stay saved.
- Cancel with typed text: confirm "Discard this note?" — [Discard] (destructive) / [Keep writing].
- Android system back = Cancel.
- App backgrounded mid-note: text is kept in memory; if the app is killed, a draft is restored next time Capture opens for that Friend+date (nice to have; not required in M1).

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
| No free-form tags yet | Only the three fixed chips. |
| Save fails | Stay on screen (no dismissal), error banner "Couldn't save this note. Your text is still here." [Try again]. Haptic `error`. |
| Opened from notification while App lock is on (M2) | Unlock first, then this screen. |
| Large text | Prompt and bullets scale; chips cap at their multiplier; accessory bar stays one row and scrolls. |
