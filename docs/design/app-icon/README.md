# App icon and splash

A closed notebook with a speech bubble on its cover: private, and about what friends tell you. The owner chose it from three options ([#113](https://github.com/bfischetti/glad-you-asked/issues/113)).

![The app icon](../../../assets/images/icon.png)

`python3 build.py` draws every file into `assets/images/`. Change the drawing there, never the pictures. `app.json` points to them, so a change needs a native build.

| File | Used for |
| --- | --- |
| `icon.png`, `icon-dark.png`, `icon-tinted.png` | iOS icon: normal, dark, tinted (`icon.png` is also the default) |
| `android-icon-foreground.png` | Android icon, on `#FBF8F3`. The notebook stays inside the circle every phone shows |
| `android-icon-monochrome.png` | Android themed icon. The phone picks the colours |
| `splash-icon.png`, `splash-icon-dark.png` | Splash, on the app's `background` colour, so opening the app doesn't flash |
| `notification-icon.png` | Android notifications: white, cut-outs only, tinted with `accent` by the phone |

- No text, and no other colours: accent, its pressed shade for the spine, and `background`.
- iOS uses flat pictures, not a Liquid Glass `.icon` file. That can come later without changing the drawing.
