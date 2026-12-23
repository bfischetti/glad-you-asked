/**
 * English strings: the source of truth for every user-facing string.
 * Use the glossary terms from CONTEXT.md. Placeholders are written `{{name}}`.
 */
export const en = {
  app: {
    name: 'Glad You Asked',
  },
  common: {
    namesTwo: '{{a}} and {{b}}',
    namesMore: '{{a}}, {{b}} +{{count}}',
  },
  home: {
    placeholder: 'Your notebook is ready.',
  },
  notif: {
    before: 'Seeing {{names}} at {{time}}, {{followups}}',
    beforeNone: 'Seeing {{names}} at {{time}} · nothing to follow up',
    beforeTomorrow: 'Seeing {{names}} tomorrow at {{time}}, {{followups}}',
    beforeTomorrowNone: 'Seeing {{names}} tomorrow at {{time}} · nothing to follow up',
    followups_one: '{{count}} follow-up',
    followups_other: '{{count}} follow-ups',
    after: 'What do you remember about {{names}}?',
  },
} as const;

export type Strings = typeof en;
