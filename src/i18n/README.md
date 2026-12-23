# i18n

All user-facing copy lives in `en.ts` and is read with `t('section.key', { param })`.
Never hardcode strings in components. Keys are type-checked, and an unknown key throws.
Dates and times are formatted with the device locale (`Intl` / `toLocaleDateString`),
never with a hardcoded format.
