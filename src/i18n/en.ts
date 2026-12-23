/**
 * English strings: the source of truth for every user-facing string.
 * Use the glossary terms from CONTEXT.md. Placeholders are written `{{name}}`.
 */
export const en = {
  app: {
    name: 'Glad You Asked',
  },
  common: {
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    discard: 'Discard',
    tryAgain: 'Try again',
    today: 'Today',
    yesterday: 'Yesterday',
    namesTwo: '{{a}} and {{b}}',
    namesMore: '{{a}}, {{b}} +{{count}}',
    comingSoon: 'Coming soon',
    home: 'Home',
  },
  // Patterns only: {{date}}, {{time}} and {{relative}} come from src/i18n/format.ts.
  date: {
    spokeOn: 'Spoke on {{date}}',
    done: 'done {{date}}',
    from: 'from {{date}}',
    spokeOnChip: 'Spoke on {{date}}',
    inTouch: 'in touch {{relative}}',
    noNotesYet: 'no notes yet',
    inTouchNoNotes: 'in touch {{relative}} · no notes yet',
    overAYearAgo: 'over a year ago',
    relative: {
      today: 'today',
      yesterday: 'yesterday',
      daysAgo_one: '{{count}} day ago',
      daysAgo_other: '{{count}} days ago',
      weeksAgo_one: '{{count}} week ago',
      weeksAgo_other: '{{count}} weeks ago',
      monthsAgo_one: '{{count}} month ago',
      monthsAgo_other: '{{count}} months ago',
    },
  },
  home: {
    title: 'Glad You Asked',
    friends: 'Friends',
    settings: 'Settings',
    writeAbout: 'Write about…',
    empty: {
      title: 'Who did you talk to lately?',
      body: "Write a few lines about a friend while it's fresh. Next time you see them, it'll be here.",
    },
    error: {
      title: "Couldn't open your notebook.",
      body: "Something went wrong reading your notes on this phone. They haven't been deleted.",
    },
  },
  write: {
    title: 'Write about…',
    searchPlaceholder: 'Search or add a friend',
    recent: 'Recent',
    add: 'Add “{{name}}”',
    addAnother: 'Add another “{{name}}”',
    archivedMatch: '“{{name}}” is archived · Unarchive',
    noFriends: 'Type a name to add your first friend.',
    go: 'Write',
    goCount: 'Write ({{count}})',
    pickedA11y: '{{name}}, picked',
    unpickA11y: 'Remove {{name}}',
    error: {
      add: "Couldn't add {{name}}. Try again.",
    },
  },
  capture: {
    prompt: 'What do you remember about {{name}}?',
    spokeOnA11y: 'Spoke on {{date}}. Change date',
    counter: '{{index}} of {{total}}',
    counterA11y: 'Friend {{index}} of {{total}}',
    skip: 'Skip',
    next: 'Next',
    save: 'Save',
    appliesToAll_one: 'Applies to {{count}} note',
    appliesToAll_other: 'Applies to all {{count}} notes',
    placeholder: 'What did you talk about?',
    bulletA11y: 'Bullet {{index}}',
    tagA11y: 'Tag {{tag}}',
    discard: {
      title: 'Discard this note?',
      confirm: 'Discard',
      keep: 'Keep writing',
    },
    error: {
      save: "Couldn't save this note. Your text is still here.",
    },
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
  settings: {
    title: 'Settings',
    rowA11y: '{{label}}, {{value}}',
    reminders: 'Reminders',
    remindersFooter: "We'll never put what you wrote in a notification.",
    before: {
      title: 'Before a meetup',
      '1h': '1 hour before',
      '2h': '2 hours before',
      '3h': '3 hours before',
      morning: 'Morning of ({{time}})',
      helper:
        "If that's before {{time}}, you'll get it at {{time}} instead, as long as that's still before the meetup.",
    },
    after: {
      title: 'After a meetup',
      '1h': '1 hour after',
      '2h': '2 hours after',
      '3h': '3 hours after',
      nextMorning: 'Next morning ({{time}})',
      helper:
        "If that's between {{quietStart}} and {{quietEnd}}, you'll get it at {{quietEnd}} instead.",
    },
    value: {
      '1h': '1 hour',
      '2h': '2 hours',
      '3h': '3 hours',
      morning: 'Morning of',
      nextMorning: 'Next morning',
    },
    pickerFooter: 'Already planned meetups keep their reminders.',
    backup: 'Backup',
    privacy: 'Privacy',
    appLock: 'App lock',
    about: 'About',
    version: 'Version',
    versionValue: '{{version}} ({{build}})',
    aboutFooter: 'Your notes stay on this phone.',
  },
  snackbar: {
    settingFailed: "Couldn't save the setting. Try again.",
  },
} as const;

export type Strings = typeof en;
