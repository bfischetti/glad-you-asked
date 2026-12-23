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
  // Patterns only: {{date}}, {{time}} and {{relative}} come from src/i18n/format.ts.
  date: {
    spokeOn: 'Spoke on {{date}}',
    done: 'done {{date}}',
    from: 'from {{date}}',
    inTouch: 'in touch {{relative}}',
    noNotesYet: 'no notes yet',
    inTouchNoNotes: 'in touch {{relative}} · no notes yet',
    relative: {
      today: 'today',
      yesterday: 'yesterday',
      daysAgo_one: '{{count}} day ago',
      daysAgo_other: '{{count}} days ago',
      weeksAgo_one: '{{count}} week ago',
      weeksAgo_other: '{{count}} weeks ago',
      monthsAgo_one: '{{count}} month ago',
      monthsAgo_other: '{{count}} months ago',
      overAYearAgo: 'over a year ago',
    },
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
