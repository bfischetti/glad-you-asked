# 06 · Relation edit

Presented as a sheet from the Brief (iOS page sheet with grabber; Android modal bottom sheet, expanded). Add, edit or remove one Relation: someone in a Friend's life. Hand-edited only.

## Layout (edit)

```
┌─────────────────────────────────────────┐
│ Cancel       Edit relation        Save  │  Save: accentText, disabled until valid
│                                         │
│ Name                                    │  label, callout
│ ┌─────────────────────────────────────┐ │
│ │ Sofía                               │ │  autofocus on add
│ └─────────────────────────────────────┘ │
│ How they relate                         │
│ ┌─────────────────────────────────────┐ │
│ │ daughter                            │ │  placeholder "daughter, partner, boss…"
│ └─────────────────────────────────────┘ │
│ Note                                    │
│ ┌─────────────────────────────────────┐ │
│ │ born 2022                           │ │  multiline, 3 lines visible
│ └─────────────────────────────────────┘ │
│                                         │
│          Remove relation                │  danger text button; edit mode only
├─────────────────────────────────────────┤
│               keyboard                  │
└─────────────────────────────────────────┘
```

Save sits top-right here (platform convention for sheets with forms) because the keyboard covers the bottom. Return on the last field also saves.

## Behaviour
- Title: "Add relation" or "Edit relation". Subtitle under it (footnote): "in Martín's life".
- Name required (trimmed, non-empty). How they relate and Note optional.
- Inputs: `surface` fill, `borderStrong` outline, `accent` outline when focused, `radius.md`, 48 min height.
- Return on Name moves to How they relate, then to Note. Return on Note saves (Notes here are short; the field wraps visually but takes no newlines).
- Remove relation → native confirm "Remove Sofía from Martín's relations?" [Remove] (destructive) / [Cancel]. No undo needed beyond the confirm.
- Cancel with changes → "Discard changes?" [Discard] / [Keep editing]. No changes → close.
- Relations are never linked to Friends; no autocomplete from Friends.

## States

| State | What shows |
| --- | --- |
| Name empty | Save disabled. No error text until a save attempt (there can't be one while disabled). |
| Long values | Fields wrap; Brief row wraps name·relation to 2 lines, note to 3 then truncates. |
| Save fails | Inline banner in the sheet: "Couldn't save. Try again." Values kept. |
