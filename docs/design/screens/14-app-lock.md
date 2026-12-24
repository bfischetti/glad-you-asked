# 14 · App lock

Issue #40. An optional lock on opening the app, with biometrics or the phone's passcode. It has nothing to do with the Recovery phrase, and the copy never mentions one next to the other.

## In Settings

Replaces the disabled row under PRIVACY.

```
│ PRIVACY                                 │
│ ┌─────────────────────────────────────┐ │
│ │ App lock                       ( ○) │ │  SwitchRow, see 11
│ └─────────────────────────────────────┘ │
│ Asks for your face, fingerprint or      │  footer
│ passcode when you open the app, and     │
│ after a minute away.                    │
```

- **On and off both authenticate first.** The switch changes only after success. Cancelled or failed: it stays as it was, with no message.
- **Phone without a passcode:** the switch can be tapped, and opens the dialog "Set a passcode first" / "App lock uses this phone's passcode, and it doesn't have one yet." [Open phone settings] [Cancel]. A disabled switch wouldn't say why.
- No snackbar: the switch says it.

## Lock screen

```
┌─────────────────────────────────────────┐
│                                         │
│                                         │
│                  🔒                     │  lock-closed-outline, 48, textSecondary
│             Glad You Asked              │  title
│                                         │
│                                         │
├─────────────────────────────────────────┤
│ ┌─────────────────────────────────────┐ │
│ │        Unlock                       │ │  primary dock
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

- The system prompt opens by itself, once, when the lock screen appears in the foreground. "Unlock" opens it again.
- **Failed or cancelled:** the same screen, no error text. The system prompt has already said what went wrong. Don't reopen the prompt by itself, or it loops.
- Nothing about the notebook: no names, no counts, no hint that a notification is waiting.
- Unlocking reveals the app with a `fast` fade; none with Reduce motion. No haptic: the system gives its own.
- Android back leaves the app.

### When it locks

- On a cold start, before any content is drawn: splash, then lock screen, with no frame of Home between.
- On returning after more than 1 minute in the background. Under a minute, nothing.
- The system's own prompt also makes the app inactive for a moment. That must not count as leaving.

### What's underneath is kept

The lock covers the app; it doesn't restart it. Someone who was halfway through a Note finds the same text, cursor and screen after unlocking. The lock must also cover modals, sheets and open dialogs, and the keyboard closes.

### From a notification

Lock screen first. After unlocking, straight to the Brief, Combined brief or Capture, without Home flashing by. If the owner doesn't unlock, the destination is kept until they do or the app is closed.

### Passcode removed from the phone later

With App lock on and no passcode left, nothing can unlock the app. It stays locked and explains, in place of the button:

> App lock needs a passcode on this phone. Set one to open your notebook.
> [Open phone settings]

It doesn't unlock by itself: removing the passcode shouldn't be a way in. On return from the phone's settings it checks again.

## In the app switcher

While App lock is on, a cover replaces the app as soon as it goes inactive: `background` fill with the lock screen's icon and name, no button. On Android the window is marked secure, which also blocks screenshots.

It goes away on return within the minute; after that, the lock screen has the same layout, so there is no jump.

## System prompt text

| Where | Text |
| --- | --- |
| Unlocking | "Unlock your notebook" |
| Turning on | "Turn on App lock" |
| Turning off | "Turn off App lock" |
| View recovery phrase ([12](./12-recovery-phrase.md)) | "See your recovery phrase" |
| iOS Face ID permission (`NSFaceIDUsageDescription`, in `app.json`) | "Glad You Asked uses Face ID to unlock your notebook and show your recovery phrase." |

If Face ID permission is refused, the phone's passcode is used instead.

## Accessibility

- While locked, screen readers can reach only the lock screen. Hide everything underneath, not just visually.
- The icon is decorative. Focus starts on "Unlock" if the system prompt was dismissed.
- Large text: name and message wrap, the button stays in its dock.

`testID`s: `app-lock-switch`, `lock-screen`, `lock-unlock`, `privacy-cover`.
