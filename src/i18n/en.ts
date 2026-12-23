/**
 * English strings: the source of truth for every user-facing string.
 * Use the glossary terms from CONTEXT.md. Placeholders are written `{{name}}`.
 */
export const en = {
  app: {
    name: 'Glad You Asked',
  },
  home: {
    placeholder: 'Your notebook is ready.',
  },
} as const;

export type Strings = typeof en;
