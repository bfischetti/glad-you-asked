# 03 · Capture

Route: `app/capture.tsx` (opened for a Friend, for a Meetup, for a Note to edit, or for a Draft). Writing the Bullets of one Note for one Friend. Used from "Write about…", from the Brief's "Add note", from a Note's "Edit", from a Draft on Home, and from the after notification. Only that last one can have several Friends: one screen per attendee, called a **sequence** here.

## Layout (writing, sequence of 3)

```
┌─────────────────────────────────────────┐
│ Cancel           1 of 3           Skip  │  sequence only: counter + Skip
│                                         │
│ What do you remember                    │  callout, textSecondary
│ about Martín?                           │  title (name in text colour)
│ Spoke on Sat 28 Dec                     │  read-only for a Meetup; else (Today ▾)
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

Last screen of a sequence: the button reads "Save". Earlier screens: "Next" (saves this Note, then goes to the next Friend). A single Friend: "Save", and no counter or Skip.

## Header

- Left: iOS "Cancel" / Android ✕. See "Leaving" below.
- Centre: "1 of 3" only in a sequence (a11y: "Friend 1 of 3").
- Right: "Skip" only in a sequence. Goes to the next Friend without saving (or closes after the last). It asks first in the same cases as Cancel; see "Leaving".

## Prompt and date

- Prompt: "What do you remember about {name}?" (two lines as above when it wraps; the name may wrap freely).
- Edit mode prompt: "{name}" as title, no question.
- Spoke on chip:
  - Standalone note: "Spoke on Today ▾" → date picker (past dates up to today). Always today when Capture opens, unless there is a Draft. **Dates only, no time**; future dates are disabled (Meetups cover the future). iOS: inline calendar in a sheet. Android: Material date dialog. Labels: "Today", "Yesterday", then the locale's medium date, with the year if it isn't this one ("12 Dec", "12 Dec 2025").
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

- Empty bullets (after trim) are dropped. If no bullets remain, **nothing is saved** and it counts as a skip (no error, no toast). From "Write about…" that goes back to its search, as Cancel does then.
- Save is optimistic: dismiss/advance immediately, write in the background. Haptic `success`.
- Done: return to Home from "Write about…" or a Draft, to the Brief from there, or to wherever the notification landed. Snackbar: "Note saved", or "{n} notes saved" for a sequence (only counting non-empty Notes). If every screen was skipped/empty: no snackbar.
- Edit mode: Save writes changes; removing all bullets is not a delete. If all bullets are removed, the button becomes "Delete note" (`danger`) and asks: "Delete this note? Its follow-ups go too." [Delete] [Cancel].

## Leaving

Cancel, Android's back and Skip follow the same rules. What matters is what changed **since Capture opened**, compared with how it opened: something typed and deleted again is no change.

| Case | What happens |
| --- | --- |
| A new Note with no text, also if its date was changed | Closes silently. Nothing is kept. |
| A saved Note without changes | Closes silently. |
| A Draft without changes | Closes silently. **The Draft is kept.** |
| A Draft with nothing left to keep: a new Note's text was all cleared, or an edit is the same as the saved Note again | Closes silently, and the Draft is gone. |
| Anything else: text written, or text or date changed. Also a saved Note whose text was all cleared. | Asks. |

The question is a native dialog, haptic `warning`:

> **Keep this as a draft?**
> You can finish it later from Home.
> [Keep draft] [Discard] [Keep writing]

When editing a saved Note:

> **Keep your changes as a draft?**
> You can finish them later from Home. The saved note stays as it was.
> [Keep draft] [Discard] [Keep writing]

- **Keep draft** closes Capture. Snackbar "Draft kept", and Home shows it at once under "Continue writing". The latest text is stored before closing. If that fails, stay on screen with the banner "Couldn't keep this draft. Your text is still here." [Try again].
- **Discard** (destructive) removes the whole Draft, also what was there before Capture opened. A saved Note stays as it was.
- **Keep writing** closes only the dialog. So does anything else that dismisses it: nothing is ever discarded without tapping Discard.
- iOS lists them in that order, with Keep writing as the cancel button. Android: Keep draft as the positive button, Keep writing as the negative one and Discard as the neutral one, apart from the other two.

**Where it goes:**

| Opened from | Closed silently | After Keep draft or Discard |
| --- | --- | --- |
| "Write about…" | Back to its search ([02](./02-write-about.md)) | Home |
| Brief, or a Draft on Home | Back there | Back there |
| After notification, Cancel | Ends the sequence. Notes already saved stay saved. | The same |
| After notification, Skip | The next Friend, or closes after the last | The same |

Only one snackbar shows when a sequence ends: the saved Notes, if there are any, else "Draft kept" if one was kept.

App in the background, closed, killed or restarted: the text stays as a Draft, without asking.

## Drafts

Issue #111. The rules are in DECISIONS.md, "Drafts": what counts as one, what it belongs to, and when it goes away. This is what the owner sees.

**While writing:** nothing. There is no "Saving…" and no "Draft saved": it would only distract. If keeping the Draft fails, nothing is shown either; Save says so if it fails too.

**Opened with a Draft**, from home or any other way: the same screen, with its Bullets, its Spoke on date, and the cursor at the end of the last Bullet with the keyboard up. A footnote in `textSecondary` under the Spoke on chip says where the text comes from:

> Draft from yesterday

- The day is the one it was last changed before opening. The footnote stays as it is while the screen is open.
- The chip shows the Draft's real date: a Draft started yesterday with "Today" says "Spoke on Yesterday". It can be changed as usual. For a Meetup it is the Meetup's date, read-only, and follows the Meetup if that is moved.
- An edit whose text was all cleared opens with one empty Bullet and "Delete note", as it was left.

**A Draft is always one Note.** Continued from Home, it has no counter and no Skip, also when it was written in a sequence. After it is saved, the attendees who were left are not offered.

**In a sequence**, an attendee with a Draft for this Meetup, or for the Note they have for it, gets their screen with that Draft. The others are as usual.

## Per-attendee sequence (after notification)

- Order = order attendees were added to the Meetup.
- Each screen as above with the Meetup's date.
- Friends who already have a Note for this Meetup open that Note in edit mode instead (at most one Note per Friend per Meetup).
- Quitting midway keeps what's saved; there's no later reminder, and Home doesn't offer to go on with the rest.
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
- An edit's Draft must remember which saved Bullet each line was, or saving would lose their Done state.
- The dates in "draft from" are days in the phone's timezone, with the strings of "in touch": Hermes has no `Intl.RelativeTimeFormat`.
- `testID`: `capture-draft-from`.
