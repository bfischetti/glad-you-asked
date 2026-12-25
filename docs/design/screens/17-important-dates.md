# 17 · Important dates

Issue #136. A day and month in a Friend's life worth remembering every year: their Birthday, or anything the owner names. Three places: a section on the Brief, rows in Home's Upcoming, and a reminder at 09:00 on the day.

## The next time

Everything below speaks of the **next time** the date comes round, and today counts.

- 29 February comes on 28 February in years without one. The date itself is still shown as 29 February.
- With a year, the count is the year of the next time minus that year: "turns 35" for a Birthday, "5 years" for any other. A count of 0 isn't shown.
- Without a year there is no count.

## On the Brief

After Follow-ups, before Relations.

```
│ 📅 Important dates             [+ Add]  │  heading
│ Birthday · 14 March                     │  bodyStrong · callout
│ in 5 days · turns 35                    │  callout, textSecondary
│ ─────────────────────────────────────── │
│ Started new job · 2 September           │
│ 3 years                                 │
│ ─────────────────────────────────────── │
│ Anniversary · 20 November               │  no year, not soon: one line
```

- Heading "Important dates" with `calendar-number-outline`, and a "+ Add" text button (a11y "Add important date") → the form.
- First line: label · day and month in the locale's order. Never the year: the count says it, and the form has it.
- Second line, left out when empty: how soon, then the count, joined by " · ". How soon is shown from 14 days before: "today", "tomorrow", "in 5 days".
- Soonest next time first; ties by label.
- Tap a row → the form for it.
- Empty: "No important dates yet. Add {name}'s birthday to get a reminder on the day." with "+ Add" still in the heading.
- An Archived friend's Brief shows them as usual and they can be edited.
- Opened from the reminder or from a Home row, the Brief scrolls until this section is in view. The reminder may not say which date it is about, so the owner must not have to look for it.

The Combined brief doesn't show Important dates.

## Form (add and edit)

A sheet, like Relation edit ([06](./06-relation-edit.md)).

```
┌─────────────────────────────────────────┐
│ Cancel         Add date           Save  │
│ in Martín's life                        │  footnote
│                                         │
│ What                                    │
│ (Birthday)(Something else)              │  choice chips
│ ┌─────────────────────────────────────┐ │
│ │ Anniversary, started new job…       │ │  only with Something else
│ └─────────────────────────────────────┘ │
│ Month                                   │
│ (Jan)(Feb)(Mar)(Apr)(May)(Jun)          │  choice chips, wrap freely
│ (Jul)(Aug)(Sep)(Oct)(Nov)(Dec)          │
│ Day              Year (optional)        │
│ ┌───────────┐    ┌──────────────────┐   │
│ │ 14        │    │ 1992             │   │  number keyboard
│ └───────────┘    └──────────────────┘   │
│                                         │
│ 14 March · Reminder at 09:00 on the     │  footnote; once the date is valid
│ day, every year                         │
│                                         │
│            Delete date                  │  danger text button; edit mode only
└─────────────────────────────────────────┘
```

**Why not the phone's date picker:** both platforms' pickers always include a year, and most people know a friend's birthday but not the year. A picker would make them invent one.

- Title "Add date" or "Edit date".
- **What:** "Birthday" is selected when adding. If the Friend already has a Birthday, "Something else" is. It isn't an error to have two.
- "Something else" shows the text field and focuses it. The text is trimmed and can't be empty. If it is exactly the word on the Birthday chip, whatever the case, save it as a Birthday.
- Otherwise nothing has the focus when adding, so all months are in view. Tapping a month moves the focus to Day if that is empty.
- **Month** names come from the locale (short on the chips, full for screen readers).
- **Day:** 1 to 31, two digits at most. **Year:** optional, from 1900 to this year.
- A date later this year is fine with this year's number: it has no count until next year.
- Save is disabled until there is a label, a month and a valid day, and the year is empty or valid.
- Cancel with changes: "Discard changes?" [Discard] / [Keep editing], as in 06.
- Saving closes the sheet and the row is there; no snackbar unless reminders are off or fail (below).
- **Delete date** → native confirm "Delete this date?", "Its reminder goes too." [Delete] / [Cancel]. No Undo.

### The footnote

| Case | Text |
| --- | --- |
| Valid date | "14 March · Reminder at 09:00 on the day, every year" |
| 29 February | The same, then on its own line "In years without 29 February, it's on 28 February." |
| Reminders are off for the app | "Reminders are off for this app. You can turn them on in your phone's settings." with `notifications-off-outline`, as in 07 |
| Archived friend | "No reminders while Martín is archived." |

### Mistakes

Shown under the field in `danger`, with a `danger` outline, when the field is left or the month or year changes. Not while the first digit is being typed.

| Case | Text |
| --- | --- |
| No such day in that month | "April has 30 days." With a year: "February 1990 has 28 days." |
| February without a year | 29 is allowed |
| Day 0 | The same text |
| Year out of range, or fewer than 4 digits | "Enter a year from 1900 to 2026." |

## On Home, in Upcoming

```
│ ┌─────────────────────────────────────┐ │
│ │ Today   Martín's birthday           │ │  accentSoft = today
│ │         turns 35                    │ │
│ ├─────────────────────────────────────┤ │
│ │ Today   Martín, Lucía +1            │ │  a Meetup
│ │ 20:00                               │ │
│ ├─────────────────────────────────────┤ │
│ │ Sat 28  Sam                         │ │
│ │         Started new job · 3 years   │ │
│ └─────────────────────────────────────┘ │
```

- From 14 days before until the end of the day itself.
- Left column: the day label as for Meetups, with no time.
- Birthday: "Martín's birthday" (`bodyStrong`), and "turns 35" on the second line if there is a count.
- Any other: the Friend's name (`bodyStrong`), and the label on the second line, with the count if there is one.
- A Birthday's first line wraps in full, so that "birthday" isn't lost after a long name. Any other date's wraps to 2 lines, then is cut at the end.
- The day never has a year, even for a date next year: it is at most 14 days ahead.
- Sorted by day with the Meetups. On the same day, Important dates come before Meetups, then by the Friend's name.
- They count towards the 5 rows shown before "Show all (8)".
- Tap → that Friend's Brief, scrolled to the section. No long-press menu.
- Upcoming is shown when it has a Meetup **or** an Important date. With only dates, "+ Plan" in its heading is the way to plan a Meetup, so the button under the Friends list is hidden as usual.
- Archived friends' dates aren't here.

## The reminder

At 09:00 on the day, every year, in the phone's timezone. 09:00 is fixed; it isn't a setting.

| Case | Body |
| --- | --- |
| Birthday | `Martín's birthday today` |
| Any other | `An important date for Martín today` |

- **The label the owner typed is never in the notification.** Settings promises "We'll never put what you wrote in a notification.", and a label can be as private as a Note ("Mum's funeral"). The tap shows which date it is. The year or age isn't in it either.
- One notification per date, never merged.
- Tap → the Friend's Brief, scrolled to the section. With App lock on, unlock first, as for Meetups.
- Saved on the day itself: before 09:00 it still reminds today; after, from next year.
- **Permission:** asked when the first date is saved, if it was never decided, once the sheet has closed. Not for an Archived friend, whose dates give no reminders. The date is saved whatever the answer. If reminders are off: snackbar "Date saved. Reminders are off."
- If scheduling fails: "Date saved, but its reminder couldn't be set."
- Renaming the Friend changes the text of the reminder. Archiving cancels it and unarchiving brings it back. Deleting the date or the Friend cancels it.
- After a restore, reminders are set again for the restored dates. Permission is asked for if there is an upcoming Meetup, **or an Important date of a Friend who isn't archived**, and it was never decided.

Android has a second channel, "Important dates", so that either kind can be turned off alone.

## States

| State | What shows |
| --- | --- |
| Large text | Brief rows wrap. In the form, Day and Year stack, and the chips wrap to as many lines as they need. Home rows as in 01. |
| Long label | Wraps on the Brief. On Home the second line wraps to 2 lines, then is cut at the end. |
| Save fails | Banner in the sheet, "Couldn't save. Try again." The text is kept. |
| Several dates on one day | A row and a reminder for each. |

## Accessibility

- Brief row: "Birthday, 14 March, in 5 days, turns 35", as a button.
- Home row: "Today, Martín's birthday, turns 35".
- The chips are two radio groups, "What" and "Month". Mistakes are announced.

## For the developer and QA

- Store "this is a Birthday" as a kind, not as the English word, so that it can be translated.
- Work with day, month and year as numbers. A date with a time or a timezone can move to the day before.
- Relative days come from strings, as for "in touch": Hermes has no `Intl.RelativeTimeFormat`.
- `expo-notifications` has a yearly trigger, which keeps working if the app isn't opened for a year. 29 February can't use it as it is. Check too what happens on iOS with many dates: it keeps at most 64 scheduled notifications per app, Meetups included, and the soonest ones matter most.
- `testID`s: `brief-add-date`, `date-row-0`…, `date-birthday`, `date-other`, `date-label`, `date-month-1`…`date-month-12`, `date-day`, `date-year`, `date-save`, `date-delete`, `upcoming-date-0`….
