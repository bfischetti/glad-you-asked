# 08 · Settings

Route: `app/settings.tsx`, pushed from Home's ⚙. Grouped list: iOS inset grouped table; Android Material list with section headers.

## Layout (M1)

```
┌─────────────────────────────────────────┐
│ ‹ Home                                  │
│ Settings                                │  largeTitle (iOS) / app bar (Android)
│                                         │
│ REMINDERS                               │  section header (iOS caps footnote / Android label in accentText)
│ ┌─────────────────────────────────────┐ │
│ │ Before a meetup          2 hours  ▸ │ │
│ ├─────────────────────────────────────┤ │
│ │ After a meetup           3 hours  ▸ │ │
│ └─────────────────────────────────────┘ │
│ We'll never put what you wrote in a     │  section footer, footnote, textSecondary
│ notification.                           │
│                                         │
│ BACKUP                                  │
│ ┌─────────────────────────────────────┐ │
│ │ Backup                 Coming soon  │ │  disabled row (textSecondary), M2
│ └─────────────────────────────────────┘ │
│                                         │
│ PRIVACY                                 │
│ ┌─────────────────────────────────────┐ │
│ │ App lock               Coming soon  │ │  disabled row, M2
│ └─────────────────────────────────────┘ │
│                                         │
│ ABOUT                                   │
│ ┌─────────────────────────────────────┐ │
│ │ Version                  1.0.0 (12) │ │
│ └─────────────────────────────────────┘ │
│ Your notes stay on this phone.          │  footer
└─────────────────────────────────────────┘
```

## Reminders

Tapping a row opens a picker:
- iOS: push a simple checkmark list screen. Android: single-choice dialog (radio buttons).

| Row | Options (default **bold**) |
| --- | --- |
| Before a meetup | 1 hour before · **2 hours before** · 3 hours before · Morning of (09:00) |
| After a meetup | 1 hour after · 2 hours after · **3 hours after** · Next morning (09:00) |

- Row value shows the short form: "1 hour", "2 hours", "3 hours", "Morning of", "Next morning".
- Helper under each picker list (footnote): Before — "If that's before 09:00, you'll get it at 09:00 instead, as long as that's still before the meetup." After — "If that's between 23:00 and 09:00, you'll get it at 09:00 instead." (Quiet window per DECISIONS.md: a prompt that would land at night moves to the next 09:00, which can be the same morning. Times locale-formatted.)
- Changing a setting applies to Meetups saved or edited afterwards. Footer note in the picker: "Already planned meetups keep their reminders." (Rescheduling everything is not in v1 per DECISIONS: reminders are rescheduled only when a Meetup is edited.)
- If notification permission is denied: a row above the group: "🔕 Reminders are off for this app." [Open phone settings] (deep-link via `Linking.openSettings()`).

## Backup / App lock placeholders (M1)

Disabled rows reading "Coming soon" so the structure is visible. M2 replaces them; a separate spec will cover the Backup flow (mode choice, Recovery phrase, Export, Restore) and App lock.

## About
- Version: app version + build number.
- Footer copy: "Your notes stay on this phone."

## States

| State | What shows |
| --- | --- |
| Large text | iOS: value moves under the label when it doesn't fit. Android: already two-line. |
| Save of a setting fails | Revert the value; snackbar "Couldn't save the setting. Try again." |
