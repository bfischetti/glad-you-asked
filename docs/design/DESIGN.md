# Glad You Asked: design system

The source of truth for how the app looks, moves and speaks. Tokens live in code at [`src/theme/tokens.ts`](../../src/theme/tokens.ts); this file explains them. Screen specs are in [`screens/`](./screens/), every user-facing string in [`copy.md`](./copy.md). Vocabulary is [CONTEXT.md](../../CONTEXT.md); behaviour is [DECISIONS.md](../DECISIONS.md), which wins if anything here disagrees.

## Contents

1. [Principles](#1-principles)
2. [Tone of voice](#2-tone-of-voice)
3. [Colour](#3-colour)
4. [Typography](#4-typography)
5. [Space, size, radius](#5-space-size-radius)
6. [Elevation](#6-elevation)
7. [Iconography](#7-iconography)
8. [Motion and haptics](#8-motion-and-haptics)
9. [Components](#9-components)
10. [Platform conventions](#10-platform-conventions)
11. [Accessibility](#11-accessibility)
12. [Navigation map](#12-navigation-map)
13. [Screen index](#13-screen-index)

---

## 1. Principles

The owner opens this app on the bus home, tired, with one hand, and wants to get three bullets down before the stop. Or they open it on the way to dinner to remember what to ask. Everything follows from that.

1. **Writing comes first.** "Write about…" is the biggest thing on Home and is always within thumb reach. Meetups are secondary and look it.
2. **One hand, bottom half.** Primary actions sit in the bottom third of the screen (or just above the keyboard). Nothing important needs a stretch to the top corners. Top bars hold only navigation and rare actions (overflow, Settings).
3. **Big, forgiving targets.** Every tap target is at least 48×48. Whole rows are tappable, not just their text. Checkboxes take the full row height.
4. **Calm, not clever.** Warm paper colours, system fonts, no gradients, no illustrations, no confetti, no streaks, no badges counting your failures. One accent colour, used for the one thing you probably want to do next.
5. **Private by default.** Nothing that looks like an account, a feed, or a share button. Notification text never carries Note content. Sensitive bullets are marked quietly, not shouted.
6. **Fast is a feature.** No splash beyond the OS launch screen, no onboarding carousel, no spinners for local reads (skeletons only after 300 ms). Saving is instant and optimistic.
7. **Forgive mistakes.** Archive and ticking are undoable from a snackbar. Only Delete asks for confirmation, and it says exactly what goes.

## 2. Tone of voice

Like a thoughtful friend's handwriting in the margin: short, plain, warm, never cute.

- **Use the glossary.** Friend, Note, Brief, Follow-up, Situation, Relation, Meetup, Spoke on, Last in touch. Never "contact", "entry", "todo", "event", "profile". See [CONTEXT.md](../../CONTEXT.md).
- **Sentence case** everywhere, including buttons and titles. "Write about…", not "Write About…".
- **Second person, present tense, no exclamation marks.** "Nothing to follow up." not "You're all caught up!"
- **Name people.** "What do you remember about Martín?" beats "Add a note".
- **Say what will happen** in confirmations: "Delete Martín and 14 notes?" with the button "Delete", not "OK".
- **Errors say what happened and what to do**, without blame or codes: "Couldn't save this note. Your text is still here. Try again."
- Use the real ellipsis character `…`, and typographic quotes `“ ”` in copy.
- Relative times for recency ("in touch 3 weeks ago"), locale-formatted absolute dates for facts ("Spoke on 12 Dec"). Never hardcode a date format; use `Intl` with the device locale.

## 3. Colour

A warm, paper-and-ink palette. One accent (terracotta) for primary actions and Follow-ups; a sage green for Situations; a muted plum for Sensitive. The app follows the OS light/dark setting; there is no in-app theme switch in v1.

Components use **roles**, never raw hex. All text roles meet WCAG AA (4.5:1) against `background` and `surface`; non-text UI (checkbox borders, input outlines, focus ring) meets 3:1.

### Roles

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| `background` | `#FBF8F3` | `#1A1714` | Screen background |
| `surface` | `#FFFFFF` | `#24201C` | Cards, sheets, inputs |
| `surfaceMuted` | `#F3EEE6` | `#2D2823` | Settings groups, chip bar, search field fill |
| `surfacePressed` | `#EDE6DB` | `#36302A` | Pressed rows (iOS; Android uses ripple in the same colour) |
| `border` | `#E6DFD3` | `#3A342E` | Hairlines, card outlines (decorative) |
| `borderStrong` | `#8F857A` | `#7E7469` | Checkbox and input outlines (3:1); track of a switch that is off (Android) |
| `text` | `#2A2622` | `#F2ECE4` | Body text, names |
| `textSecondary` | `#655D54` | `#B8AEA2` | Dates, "in touch …", helpers, Done bullets |
| `textFaded` | `#7A7066` | `#9A9085` | Open Follow-ups older than 90 days |
| `textPlaceholder` | `#70675E` | `#988E83` | Input placeholders |
| `accent` | `#A84B24` | `#E8916A` | Primary button fill, focused outline |
| `onAccent` | `#FFFFFF` | `#1A1714` | Text/icon on `accent` |
| `switchThumb` | `#FFFFFF` | `#F2ECE4` | Thumb of a switch that is on (Android; iOS always has a white one) |
| `accentText` | `#A04620` | `#EE9C77` | Links, text buttons, selected chip text |
| `accentSoft` | `#F6E4D9` | `#47302A` | Selected chips, picked Friends, today's Meetup |
| `accentPressed` | `#8E3D1B` | `#D27C55` | Pressed primary button |
| `followup` / `followupSoft` | `#A84B24` / `#F6E4D9` | `#E8916A` / `#47302A` | Ticked Follow-up checkbox, `#followup` chip |
| `situation` / `situationSoft` | `#2F6656` / `#DDEDE7` | `#7FC2AC` / `#23382F` | Ticked Situation checkbox, `#situation` chip |
| `sensitive` / `sensitiveSoft` | `#7D4A72` / `#F1E3EE` | `#D9A6CE` / `#3D2A39` | Sensitive marker, `#sensitive` chip |
| `tagText` | `#5D6170` | `#AEB2C0` | Free-form tags inside bullets |
| `danger` / `onDanger` / `dangerSoft` | `#B3261E` / `#FFFFFF` / `#F9DEDC` | `#F2B8B5` / `#601410` / `#4A2523` | Delete, errors |
| `snackbar` / `onSnackbar` | `#2A2622` / `#F7F2EA` | `#F2ECE4` / `#2A2622` | Snackbar (inverted) |
| `scrim` | `rgba(26,23,20,.40)` | `rgba(0,0,0,.55)` | Behind sheets and dialogs |
| `focusRing` | `#A84B24` | `#EE9C77` | Keyboard / switch-access focus |

### Measured contrast (key pairs)

| Pair | Light | Dark |
| --- | --- | --- |
| text / background | 14.2 | 15.2 |
| textSecondary / surface | 6.5 | 7.4 |
| textFaded / background | 4.6 | 5.7 |
| onAccent / accent | 5.7 | 7.4 |
| accentText / surface | 6.2 | 7.4 |
| situation / surface | 6.7 | 7.9 |
| sensitive / surface | 6.8 | 7.9 |
| danger / surface | 6.5 | 9.5 |
| borderStrong / surface (non-text, ≥3) | 3.6 | 3.5 |

All 34 role pairs used in the specs were checked (≥4.5 for text, ≥3 for non-text). If you change a token, re-check its pairs.

**One exception:** in dark, `switchThumb` is 2.1 against its `accent` track. It is 15.2 against the background and larger than the track, so its shape is clear, and on or off is shown by its position and the track (7.4 against the background). Don't use `onAccent` for it: in dark that is the background's colour, and the thumb disappears.

### Rules

- **Colour never carries meaning alone.** Follow-ups and Situations are distinguished by their section heading and icon; Sensitive by an icon *and* the word "Sensitive" for screen readers; faded Follow-ups by colour *and* the "from 4 Jul" date line.
- **Fading uses `textFaded`, not opacity**, so it stays readable.
- **One filled accent button per screen.** Everything else is a text button, outline button or row.
- No pure black or pure white backgrounds; they look harsh at night.

## 4. Typography

System fonts only: SF Pro on iOS, Roboto on Android. No custom font to load, and both honour Dynamic Type / font scale.

| Variant | iOS (size/line, weight) | Android (size/line, weight) | Used for |
| --- | --- | --- | --- |
| `largeTitle` | 34/41, 700 | 32/40, 400 | Home title (iOS large title), Settings title |
| `title` | 28/34, 700 | 28/36, 500 | Friend name on Brief and Capture |
| `heading` | 20/25, 600 | 20/26, 500 | Section headings: Upcoming, Friends, Follow-ups… |
| `body` | 17/24, 400 | 16/24, 400 | Bullets, inputs, row titles |
| `bodyStrong` | 17/24, 600 | 16/24, 500 | Friend name in rows, button labels |
| `callout` | 15/20, 400 | 14/20, 400 | Row second line, Spoke on line, helper copy |
| `footnote` | 13/18, 400 | 12/16, 400 | Note dates, "done 3 Jan", counts |
| `label` | 15/20, 500 | 14/20, 500 | Chips, small buttons |
| `overline` | 12/16, 600 | 11/16, 500 | Small caps-style labels (sparingly) |

### Font scaling

- **Never disable font scaling.** Body, bullets and names scale without a cap.
- Chrome (chips, tab-like labels, large titles) caps at the `maxFontSizeMultiplier` in tokens so layouts don't explode; content never does. The one exception is "(recommended)" after an option's name, which stops at 2×: it is too long for a phone at the largest sizes.
- **Bars that stay on screen** cap at **1.5×** (`barMaxFontSizeMultiplier`): the modal header's title and buttons, and compact buttons in the bar above the keyboard. They leave the space to what's being read or typed.
- At the largest accessibility sizes, rows grow vertically, two-line rows wrap rather than truncate the name, and the chip bar scrolls horizontally. Test at 200% (iOS AX5, Android 2.0).
- Use tabular numbers (`fontVariant: ['tabular-nums']`) for times in Upcoming rows.

### Long text

- Friend names: wrap to 2 lines in rows, then truncate with `…` at the end. On Brief/Capture titles, wrap without truncation.
- Bullets: never truncate on Brief or Capture. Combined brief: never truncate either (it's for reading).
- Places on Meetup rows: one line, truncate at end.

## 5. Space, size, radius

### Space (4-pt grid)

`xxs 2 · xs 4 · sm 8 · md 12 · lg 16 · xl 24 · xxl 32 · xxxl 48`

- Screen horizontal padding: `lg` (16).
- Between a section heading and its first row: `sm` (8). Between sections: `xl` (24).
- Between rows inside a list: rows are separated by hairlines (`border`) inset by `lg`, not by gaps.
- Bullet to bullet in a Note: `sm` (8).

### Sizes

| Token | Value | Notes |
| --- | --- | --- |
| `minTapTarget` | 48 | Both platforms. Use `hitSlop` for visually smaller things. |
| `primaryButtonHeight` | 56 | "Write about…", "Add note", Save, Continue |
| `buttonHeight` | 48 | Dialog and secondary buttons |
| `chipHeight` | 36 | Visual; hit area padded to 48 |
| `checkbox` | 24 | Visual; whole row is the hit area |
| `rowMinHeight` | 64 | Friend and Upcoming rows |
| `maxContentWidth` | 640 | Center content on tablets / landscape |

### Radius

`sm 6` checkboxes · `md 12` cards, inputs, rows-as-cards · `lg 20` sheet top corners, dialogs · `pill` chips and the primary button.

## 6. Elevation

Mostly flat. Cards are outlined with `border`, not shadowed. Elevation is only for things that float:

| Level | Use |
| --- | --- |
| `flat` | Everything by default |
| `dock` | Bottom action dock while content scrolls under it (show the shadow only when content is underneath) |
| `floating` | Android Extended FAB |
| `overlay` | Sheets, dialogs, snackbar |

In dark mode, iOS shadows are nearly invisible; floating things rely on being `surface` over `background`.

## 7. Iconography

Use **Ionicons** from `@expo/vector-icons` (ships with Expo, no extra dependency), **outline** style at 24, `filled` style only for a selected/ticked state. Icons are always paired with text for primary actions; icon-only buttons get an `accessibilityLabel` from i18n.

| Meaning | Ionicon | Notes |
| --- | --- | --- |
| Write about… | `create-outline` | On the primary button, left of label |
| Add note (Brief) | `create-outline` | |
| Plan a meetup | `calendar-outline` | Upcoming section action |
| Settings | `settings-outline` | Home top bar |
| Overflow (Brief, Meetup) | iOS `ellipsis-horizontal-circle-outline`, Android `ellipsis-vertical` | Platform-specific |
| Back | Native stack header (don't draw your own) | |
| Close (modal) | iOS text button "Cancel"; Android `close` | Platform-specific |
| Follow-up section | `chatbubble-ellipses-outline` | Section heading icon |
| Situation section | `leaf-outline` | Section heading icon; "something ongoing" |
| Relations section | `people-outline` | |
| Notes section | `document-text-outline` | |
| Sensitive marker | `hand-left-outline` in `sensitive` | "Handle with care". Never a lock (that means App lock) or a warning triangle (too alarming). |
| Checkbox empty / ticked | Drawn, not an icon (see Components) | |
| Search | `search` | In "Write about…" field |
| Add Friend | `person-add-outline` | The *Add "…"* row |
| Picked Friend | `checkmark-circle` (filled, `accent`) | |
| Place | `location-outline` | Meetup row second line |
| Archive | `archive-outline` | Menu action |
| Delete | `trash-outline` in `danger` | Menu action |
| Notifications off hint | `notifications-off-outline` | |
| Error | `alert-circle-outline` in `danger` | |
| App lock | `lock-closed-outline` | Lock screen only, never for Sensitive or encrypted backups |
| Choose a file | `folder-open-outline` | Restore from backup |

**App icon, splash and notification icon:** see [`app-icon/`](./app-icon/README.md).

## 8. Motion and haptics

Motion confirms, it doesn't decorate. Durations: `fast 120` · `base 200` · `slow 300`. Easing: `standard` (0.2, 0, 0, 1) for most, `enter` / `exit` for sheets.

| Moment | Motion | Haptic |
| --- | --- | --- |
| Tick a Follow-up / Situation | Checkbox fills (`fast`), text strikes through, row lingers `tickLingerMs` (600) then collapses out of the open list (`base`). Snackbar "Follow-up done · Undo". | `selection` |
| Untick | Reverse; row returns to its date-ordered place | `selection` |
| Pick a Friend in "Write about…" | Check icon scales in (`fast`) | `selection` |
| Select a tag chip | Chip fill (`fast`), tag text inserted at cursor | `selection` |
| Save a Note | Screen dismisses (native), snackbar "Note saved" on Brief/Home | `success` |
| Delete confirm appears | Native dialog | `warning` |
| Save fails | Error banner slides in under the header (`base`) | `error` |
| Sheets | Native modal presentation (iOS sheet / Android bottom sheet), `slow` | none |
| Screen transitions | Native stack defaults. Don't customise. | none |

- **Reduce motion** (OS setting): all durations become 0; the tick linger stays (it's information, not decoration) but without the collapse animation. Haptics stay.
- No haptics on typing, scrolling, or navigation.
- No looping or attention-seeking animation anywhere.

## 9. Components

Shared building blocks. Each screen spec refers to these by name.

### Bottom action dock

A strip pinned to the bottom safe area holding the screen's primary action (and at most one secondary text button). Background `background`; `dock` elevation only when content scrolls underneath.

```
│                                         │
├─────────────────────────────────────────┤  ← shadow only when content is under it
│  ┌───────────────────────────────────┐  │
│  │  ✎  Write about…                  │  │  56 high, pill, accent fill
│  └───────────────────────────────────┘  │
│              ▁▁▁▁▁▁▁▁                   │  ← home indicator / gesture bar (safe area)
```

- Full width minus `lg` padding on both platforms. On Android this replaces the Extended FAB: a full-width bottom button is easier to hit one-handed and keeps the two platforms the same. (If QA finds it fights Android conventions, the fallback is an Extended FAB bottom-right, same label.)
- When the keyboard is open, the dock rides above it.

### Keyboard accessory bar

On Capture and "Write about…", a bar directly above the keyboard. Holds chips on the left (horizontally scrollable) and the primary action on the right. This is the thumb zone when typing.

```
├─────────────────────────────────────────┤
│ [#followup][#situation][#sensitive][#ca›│ Save │
├─────────────────────────────────────────┤
│              keyboard                   │
```

### Rows

- **Friend row**: name (`bodyStrong`) + second line (`callout`, `textSecondary`): "in touch 3 weeks ago", "no notes yet", or both "in touch yesterday · no notes yet". Min height 64. Whole row taps to the Brief. No chevron on Android; chevron on iOS.
- **Meetup row** (Upcoming): left: day + time stacked (`footnote` / `bodyStrong`, tabular), right: names ("Martín, Lucía +1") and place. Today's Meetups get an `accentSoft` background.
- **Settings row**: label + value on the right (iOS) / label with value below (Android, Material list row).

### Checkbox row (Follow-up / Situation)

```
┌─────────────────────────────────────────┐
│ ☐  Ask how the apartment search went    │   body, text
│    12 Dec                               │   footnote, textSecondary
└─────────────────────────────────────────┘
```

- 24 visual box, `radius.sm`, `borderStrong` outline. Ticked: fill `followup` or `situation`, check in `onAccent`.
- The whole row (≥48 high) toggles. Long-press opens the source Note.
- Fixed tags are **not shown** in the text (the section and checkbox already say it); free-form tags are shown inline in `tagText`; `#sensitive` becomes the Sensitive marker.
- **Faded**: text and date in `textFaded`, date line reads "from 4 Jul". Faded Follow-ups still tick normally.
- **Sensitive**: `hand-left-outline` icon (18, `sensitive`) before the text; accessibility label prefix "Sensitive:".
- Done (seen inside a Note): text struck through in `textSecondary`, date line "done 3 Jan".

### Bullet (inside a Note on the Brief)

- Plain bullets: `•` in `textSecondary`, text `body`.
- Follow-up/Situation bullets in a Note show their checkbox in place of `•`.
- Free-form tags inline in `tagText`; fixed tags hidden as above.

### Chips

Pill, 36 high, `label` text. Unselected: `surfaceMuted` fill, `text`. Selected / filter active: `accentSoft` fill, `accentText`. Fixed-tag chips in the tag bar use their colour role (`followupSoft`/`followup`, etc.) so they're recognisable at a glance.

### Sheets and dialogs

- **Sheets** for short forms (Relation edit, Spoke on date, Meetup friend picker). iOS: native page sheet with grabber. Android: modal bottom sheet. Top corners `radius.lg`.
- **Dialogs** only for destructive confirmation, plus two M2 cases: accepting backups without encryption, and explaining that the phone needs a passcode. Use native `Alert` (iOS) / Material dialog (Android). The destructive button is labelled with the verb ("Delete"), styled destructive on iOS, and is never the default. On Android it has our accent colour, like every dialog button: the theme sets one colour for all of them, and a custom dialog isn't worth it (#105). The title and the verb carry the warning. Menus and buttons in our own screens still use `danger` for Delete.

### Snackbar

Bottom, above the dock, inverted colours, `snackbarMs` (5 s). One action max ("Undo"). Used for: Note saved, Follow-up/Situation done, Friend archived, Meetup deleted. Announced to screen readers.

### Empty state

Text only, no illustration. `heading` sentence + `callout` helper in `textSecondary`, centred in the available space, with the screen's normal primary action still in the dock (don't duplicate it in the empty state).

### Error banner

Inline under the header: `dangerSoft` fill, `alert-circle-outline`, one sentence + "Try again" text button. Never a modal for errors. Never lose the owner's typed text.

### Loading

SQLite reads are local and fast. Render nothing extra for the first `loadingDelayMs` (300 ms); if still loading, show skeleton rows (`surfaceMuted` blocks matching row shapes, no shimmer). No spinners except inside a button while it's busy (e.g. "Restore", M2).

## 10. Platform conventions

Same layout and copy on both; platform-native chrome where it differs.

| Thing | iOS | Android |
| --- | --- | --- |
| Home title | Large title "Glad You Asked" collapsing on scroll | Top app bar, title left |
| Back | Native back with previous title | Native up arrow + system back gesture |
| Modal close | "Cancel" text button top-left | `close` icon top-left |
| Modal confirm in header | Only where no dock exists (Relation edit: "Save" top-right) | Same, as text button |
| Overflow menu | `ellipsis-horizontal-circle-outline` → native context menu / action sheet | `ellipsis-vertical` → Material menu |
| Destructive confirm | `Alert` with destructive style | Material dialog, accent text button |
| Pressed feedback | `surfacePressed` highlight | Ripple in `surfacePressed` |
| Date / time pickers | Native inline / compact `DateTimePicker` | Native Material date then time dialogs |
| Swipe actions on rows | None in v1 (discoverability; menus suffice) | None |
| Switches | Native `Switch`, `accent` track on | Native `Switch`, `accent` track and `switchThumb` on; `borderStrong` track off, because Android's own almost disappears in dark |
| Haptics | Taptic as in §8 | Same intents; skip if device has none |
| Notification permission | Asked on first Meetup save | Same (Android 13+ runtime permission) |

## 11. Accessibility

- AA contrast for all text, 3:1 for UI (see §3).
- 48×48 minimum targets; whole-row hit areas.
- Every icon-only control has an i18n `accessibilityLabel`.
- Checkbox rows: `accessibilityRole="checkbox"`, `accessibilityState={{ checked }}`, label = bullet text (with "Sensitive:" prefix if marked; with ", from 4 Jul" if faded).
- Section headings: `accessibilityRole="header"`.
- Snackbars and error banners announce via `AccessibilityInfo.announceForAccessibility`.
- Focus order follows visual order; on opening Capture, focus goes to the first bullet input.
- Font scaling as in §4; test at 200%.
- Reduce motion as in §8.
- No information conveyed by colour alone (see §3 rules).

## 12. Navigation map

Expo Router stack. No tab bar: there are only two top-level places (Home and Settings) and a tab bar would be chrome without purpose.

```
Home (index)
├── "Write about…" (modal)            ──► Capture (stack, one per picked Friend) ──► back to origin
├── Brief /friend/[id]
│     ├── Add note ──► Capture (Friend preselected)
│     ├── Edit note ──► Capture (edit mode)
│     ├── Relation edit (sheet)
│     └── ⋯ Rename (sheet) · Archive · Delete (dialog)
├── Meetup create (modal) / Meetup edit /meetup/[id] (modal)
├── Archived friends /archived
└── Settings /settings
      ├── Notification timings (inline pickers)
      └── Backup /settings/backup
            ├── Backup mode ──► Recovery phrase: show ► check (modal)
            ├── View recovery phrase
            └── Restore from backup (modal) ──► Home

First launch, empty notebook:
  Welcome ──► Start fresh ──► Home
          └─► Restore from backup (modal) ──► Home

With App lock on, the lock screen covers all of the above until unlocked.

From notifications:
  Before, one Friend ──► Brief
  Before, group      ──► Combined brief /meetup/[id]/brief ──► Brief
  After              ──► Capture sequence for the Meetup's attendees
```

## 13. Screen index

| # | Screen | Spec |
| --- | --- | --- |
| 01 | Home | [screens/01-home.md](./screens/01-home.md) |
| 02 | Write about… | [screens/02-write-about.md](./screens/02-write-about.md) |
| 03 | Capture | [screens/03-capture.md](./screens/03-capture.md) |
| 04 | Brief | [screens/04-brief.md](./screens/04-brief.md) |
| 05 | Combined brief | [screens/05-combined-brief.md](./screens/05-combined-brief.md) |
| 06 | Relation edit | [screens/06-relation-edit.md](./screens/06-relation-edit.md) |
| 07 | Meetup create / edit / delete | [screens/07-meetup.md](./screens/07-meetup.md) |
| 08 | Settings | [screens/08-settings.md](./screens/08-settings.md) |
| 09 | Archive, delete, archived friends, rename | [screens/09-archive-delete.md](./screens/09-archive-delete.md) |
| 10 | Notifications | [screens/10-notifications.md](./screens/10-notifications.md) |
| 11 | Settings → Backup, mode, export (M2) | [screens/11-backup.md](./screens/11-backup.md) |
| 12 | Recovery phrase: show, check, view, reset (M2) | [screens/12-recovery-phrase.md](./screens/12-recovery-phrase.md) |
| 13 | First launch, Restore from backup (M2) | [screens/13-restore.md](./screens/13-restore.md) |
| 14 | App lock (M2) | [screens/14-app-lock.md](./screens/14-app-lock.md) |
| 15 | Where backups are saved (M3) | [screens/15-cloud-backup.md](./screens/15-cloud-backup.md) |
| — | All copy | [copy.md](./copy.md) |

### Reading the wireframes

ASCII wireframes are at roughly 390 pt wide (iPhone 15 / Pixel 8). `[ ]` is a button, `( )` a chip, `☐ ☑` checkboxes, `▸` an iOS chevron, `⋯` the overflow menu, `✎` the write icon, `✋` the Sensitive marker, `░` a skeleton block. Copy in wireframes is illustrative; the exact strings and i18n keys are in [copy.md](./copy.md).

Sample data used across specs: Martín, Lucía Fernández-Oyarzábal (long, accented name), Sam, Grandmother Wilhelmina Brennan-Ó Súilleabháin (very long).
