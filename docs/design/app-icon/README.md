# App icon and splash: three options

For the owner to pick one ([#113](https://github.com/bfischetti/glad-you-asked/issues/113)). They replace Expo's placeholders. All use the app's own colours, with no text.

![The three options side by side](./options.png)

| | Idea | For | Against |
| --- | --- | --- | --- |
| **A. Open notebook** | A notebook, open to read or write | Calm and simple. Already matches the notification icon | Common: could be a reading app |
| **B. What they told you** | Something said, kept as bullets | Clearest at small sizes. Shows both talking and writing | Looks like a messaging app, which this isn't |
| **C. The notebook you keep** (recommended) | A closed notebook about conversations | Says the most about this app: private, and about people. Least like other apps | Pale tile, so quieter on a light wallpaper. The notification icon would change to match |

**I recommend C.** It is the only one that says both "notebook" and "what friends tell you", and closed suits something private.

## Each option in use

Every sheet shows iOS (normal, dark, tinted), Android (normal, themed), real sizes on light and dark wallpapers, and the splash in light and dark. The splash is only the drawing on the app's background colour, so opening the app doesn't flash. These are drawings, not screenshots: phones add their own shape and shading.

### A. Open notebook
![Option A in use](./sheet-a.png)

### B. What they told you
![Option B in use](./sheet-b.png)

### C. The notebook you keep
![Option C in use](./sheet-c.png)

## After the choice

1. The designer exports the final files from the chosen drawing: iOS icon (normal, dark, tinted), Android foreground, background and one-colour layers, splash in light and dark, and the notification icon if C or B wins.
2. They go into `assets/` and `app.json`, and ship in the next native build.
3. The options that weren't chosen are deleted from this folder.

`option-*.svg` are the drawings. `python3 build.py` redraws everything here.
