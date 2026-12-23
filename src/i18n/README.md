# i18n

All user-facing copy lives in `en.ts` and is read with `t('section.key', { param })`.
Never hardcode strings in components. Keys are type-checked, and an unknown key throws.
A key with `_one` / `_other` forms is read without the suffix: `t('notif.followups', { count })`.

Dates and times are formatted only by `format.ts`, with the settings from `deviceFormatContext()`
in `device.ts` (region, 12/24 h clock, time zone). ESLint rejects `toLocaleDateString`,
`toLocaleTimeString`, `toLocaleString` and `Intl.DateTimeFormat` anywhere else.
