import { formatDayMonth, monthNames, type FormatContext } from '../format';
import {
  draftDetails,
  draftFromLabel,
  badDayMessage,
  badYearMessage,
  dateReminderPreview,
  importantDateDetails,
  backupWhen,
  reminderPreview,
  meetupTitle,
  attendeeNames,
  upcomingDayLabel,
  doneLabel,
  friendDetail,
  noteHeading,
  notesSavedMessage,
  openItemDetail,
  spokeOnLabel,
} from '../labels';

const ctx: FormatContext = {
  locale: 'en-GB',
  uses24hourClock: true,
  timeZone: 'Europe/London',
  now: new Date('2026-12-23T12:00:00Z'),
};

describe('spokeOnLabel', () => {
  it('says Today and Yesterday, then a short date', () => {
    expect(spokeOnLabel('2026-12-23', '2026-12-23', ctx)).toBe('Today');
    expect(spokeOnLabel('2026-12-22', '2026-12-23', ctx)).toBe('Yesterday');
    expect(spokeOnLabel('2026-12-12', '2026-12-23', ctx)).toBe('12 Dec');
    expect(spokeOnLabel('2025-12-12', '2026-12-23', ctx)).toBe('12 Dec 2025');
  });
});

describe('friendDetail (second line of a Friend row)', () => {
  const today = '2026-12-23';

  it('says "no notes yet" for a new Friend', () => {
    expect(friendDetail({ lastInTouch: null, hasNotes: false }, today)).toBe('no notes yet');
  });

  it('says when they were last in touch', () => {
    expect(friendDetail({ lastInTouch: '2026-12-22', hasNotes: true }, today)).toBe(
      'in touch yesterday',
    );
    expect(friendDetail({ lastInTouch: '2026-12-02', hasNotes: true }, today)).toBe(
      'in touch 3 weeks ago',
    );
  });

  it('says both after a past Meetup with no Note', () => {
    expect(friendDetail({ lastInTouch: '2026-12-23', hasNotes: false }, today)).toBe(
      'in touch today · no notes yet',
    );
  });
});

describe('notesSavedMessage', () => {
  it('names the one Note, or counts the Notes of several Friends', () => {
    expect(notesSavedMessage(1, 1)).toBe('Note saved');
    expect(notesSavedMessage(2, 3)).toBe('2 notes saved');
    expect(notesSavedMessage(1, 3)).toBe('1 note saved');
  });

  it('is nothing when every Friend was skipped or left empty', () => {
    expect(notesSavedMessage(0, 1)).toBeNull();
    expect(notesSavedMessage(0, 3)).toBeNull();
  });
});

describe('Brief labels', () => {
  it("heads a Note with Spoke on, and the Meetup's place if it has one", () => {
    expect(noteHeading({ spokeOn: '2026-12-12' }, ctx)).toBe('Spoke on 12 Dec');
    expect(noteHeading({ spokeOn: '2025-12-02', place: 'Bar Lucía' }, ctx)).toBe(
      'Spoke on 2 Dec 2025 · Bar Lucía',
    );
  });

  it('says when an item was done, on the local day', () => {
    expect(doneLabel('2026-01-03T10:00:00.000Z', ctx)).toBe('done 3 Jan');
    expect(doneLabel('2026-01-03T23:30:00.000Z', { ...ctx, timeZone: 'Asia/Tokyo' })).toBe(
      'done 4 Jan',
    );
  });

  it('dates an open item, with "from" once it is faded', () => {
    expect(openItemDetail({ spokeOn: '2026-12-12', faded: false }, ctx)).toBe('12 Dec');
    expect(openItemDetail({ spokeOn: '2026-07-04', faded: true }, ctx)).toBe('from 4 Jul');
  });
});

describe('upcomingDayLabel', () => {
  // Local dates on both sides, so the test holds in any time zone.
  const now = new Date(2026, 11, 23, 15);
  const local: FormatContext = { locale: 'en-GB', uses24hourClock: true };
  const label = (month: number, day: number, year = 2026) =>
    upcomingDayLabel(new Date(year, month, day, 20), now, local);

  it('says Today and Tomorrow, then the weekday for the rest of a week', () => {
    expect(label(11, 23)).toBe('Today');
    expect(label(11, 24)).toBe('Tomorrow');
    expect(label(11, 25)).toBe('Fri 25');
    expect(label(11, 29)).toBe('Tue 29');
  });

  it('is a short date from a week on, when the weekday would be ambiguous', () => {
    expect(label(11, 30)).toBe('30 Dec');
    expect(label(0, 3, 2027)).toBe('3 Jan 2027');
  });
});

it('attendeeNames names at most two Friends and counts the rest', () => {
  expect(attendeeNames(['Martín'])).toBe('Martín');
  expect(attendeeNames(['Martín', 'Lucía'])).toBe('Martín and Lucía');
  expect(attendeeNames(['Martín', 'Lucía', 'Ana', 'Ben'])).toBe('Martín, Lucía +2');
});

describe('meetupTitle', () => {
  const now = new Date(2026, 11, 23, 15);
  const local: FormatContext = { locale: 'en-GB', uses24hourClock: true };
  it.each([
    [new Date(2026, 11, 23, 20), 'Today, 20:00'],
    [new Date(2026, 11, 24, 13, 30), 'Tomorrow, 13:30'],
    [new Date(2026, 11, 28, 20), 'Mon 28 Dec, 20:00'],
    [new Date(2026, 11, 22, 20), 'Tue 22 Dec, 20:00'],
    [new Date(2027, 0, 2, 20), 'Sat 2 Jan 2027, 20:00'],
  ])('reads %s as "%s"', (startsAt, title) => {
    // Some engines put a comma after the weekday.
    expect(meetupTitle(startsAt, now, local).replace(/^(\w{3}),/, '$1')).toBe(title);
  });
});

describe('reminderPreview', () => {
  const now = new Date(2026, 11, 23, 15);
  const local: FormatContext = { locale: 'en-GB', uses24hourClock: true };
  const preview = (
    startsAt: Date,
    timings: Parameters<typeof reminderPreview>[0]['timings'] = { before: '2h', after: '3h' },
  ) => reminderPreview({ startsAt, timings, now }, local);

  it.each([
    ['today', new Date(2026, 11, 23, 20), 'Reminder at 18:00 · Note prompt at 23:00'],
    ['today', new Date(2026, 11, 23, 21), 'Reminder at 19:00 · Note prompt tomorrow at 09:00'],
    ['tomorrow', new Date(2026, 11, 24, 20), 'Reminder at 18:00 · Note prompt at 23:00'],
    ['tomorrow', new Date(2026, 11, 24, 21), 'Reminder at 19:00 · Note prompt on 25 Dec at 09:00'],
    ['later', new Date(2026, 11, 28, 21), 'Reminder at 19:00 · Note prompt on 29 Dec at 09:00'],
    ['later', new Date(2026, 11, 31, 21), 'Reminder at 19:00 · Note prompt on 1 Jan 2027 at 09:00'],
  ])('for a Meetup %s at %s', (_, startsAt, text) => expect(preview(startsAt)).toBe(text));

  it('has the same days when it is too soon for a reminder', () => {
    const next = { before: '3h', after: 'nextMorning' } as const;
    const late = new Date(2026, 11, 23, 23, 30);
    const soon = (startsAt: Date) => reminderPreview({ startsAt, timings: next, now: late }, local);
    expect(preview(new Date(2026, 11, 23, 16))).toBe(
      'No reminder (too soon) · Note prompt at 19:00',
    );
    expect(soon(new Date(2026, 11, 23, 23, 45))).toBe(
      'No reminder (too soon) · Note prompt tomorrow at 09:00',
    );
    expect(soon(new Date(2026, 11, 24, 1))).toBe(
      'No reminder (too soon) · Note prompt on 25 Dec at 09:00',
    );
  });
});

describe('backupWhen', () => {
  it.each([
    [new Date(2026, 11, 23, 14, 32), 'Today at 14:32'],
    [new Date(2026, 11, 22, 9, 10), 'Yesterday at 09:10'],
    [new Date(2026, 11, 12, 14, 32), '12 Dec at 14:32'],
    [new Date(2025, 11, 12, 14, 32), '12 Dec 2025 at 14:32'],
    // The phone's clock was ahead.
    [new Date(2026, 11, 24, 14, 32), '24 Dec at 14:32'],
  ])('says when, for %s', (madeAt, text) =>
    expect(
      backupWhen(madeAt, new Date(2026, 11, 23, 15), { locale: 'en-GB', uses24hourClock: true }),
    ).toBe(text),
  );

  it('starts lower case inside a sentence', () => {
    const inline = (day: number) =>
      backupWhen(
        new Date(2026, 11, day, 14, 32),
        new Date(2026, 11, 23, 15),
        { locale: 'en-GB', uses24hourClock: true },
        { inline: true },
      );
    expect([23, 22, 12].map(inline)).toEqual([
      'today at 14:32',
      'yesterday at 14:32',
      '12 Dec at 14:32',
    ]);
  });
});

describe('Important dates', () => {
  const us: FormatContext = { ...ctx, locale: 'en-US', uses24hourClock: false };

  it('says the day in the order of the locale, 29 February too', () => {
    expect(formatDayMonth({ month: 3, day: 14 }, ctx)).toBe('14 March');
    expect(formatDayMonth({ month: 2, day: 29 }, us)).toBe('February 29');
    expect(monthNames(us)[0]).toEqual({ short: 'Jan', long: 'January' });
    expect(monthNames(us)[11]).toEqual({ short: 'Dec', long: 'December' });
  });

  it.each([
    [0, 35, ['today', 'turns 35']],
    [1, null, ['tomorrow']],
    [14, 1, ['in 14 days', 'turns 1']],
    [15, 35, ['turns 35']],
    [15, null, []],
  ])('says how soon from 14 days before: %i days, %p', (daysUntil, count, expected) => {
    const birthday = { kind: 'birthday', label: null, next: '2027-01-01' } as const;
    expect(importantDateDetails({ ...birthday, daysUntil, count })).toEqual(expected);
  });

  it('counts years for any other than a Birthday', () => {
    const job = { kind: 'other', label: 'New job', next: '2027-01-01', daysUntil: 20 } as const;
    expect(importantDateDetails({ ...job, count: 1 })).toEqual(['1 year']);
    expect(importantDateDetails({ ...job, count: 5 })).toEqual(['5 years']);
  });

  it('says when the reminder comes, and where 29 February goes', () => {
    expect(dateReminderPreview({ month: 3, day: 14 }, { ...ctx, timeZone: undefined })).toBe(
      '14 March · Reminder at 09:00 on the day, every year',
    );
    expect(dateReminderPreview({ month: 2, day: 29 }, { ...us, timeZone: undefined })).toBe(
      "February 29 · Reminder at 9:00 AM on the day, every year\nIn years without February 29, it's on February 28.",
    );
  });

  it('explains mistakes', () => {
    expect(badDayMessage({ month: 4, year: null, days: 30 }, ctx)).toBe('April has 30 days.');
    expect(badDayMessage({ month: 2, year: 1990, days: 28 }, ctx)).toBe(
      'February 1990 has 28 days.',
    );
    expect(badYearMessage({ min: 1900, max: 2026 })).toBe('Enter a year from 1900 to 2026.');
  });
});

describe('Drafts', () => {
  const ctx: FormatContext = { locale: 'en-GB', uses24hourClock: true };
  const now = new Date(2026, 11, 29, 9);
  const draft = (friend: string, extra = {}) => ({
    friend: { id: friend },
    // The evening before: another day, though less than 24 hours ago.
    changedAt: new Date(2026, 11, 28, 23, 30),
    spokeOn: '2026-12-12',
    editsNoteFrom: null,
    meetupOn: null,
    ...extra,
  });

  it('says since when', () => {
    expect(draftFromLabel(new Date(2026, 11, 28, 23, 30), now)).toBe('Draft from yesterday');
    expect(draftFromLabel(new Date(2026, 11, 26), now)).toBe('Draft from 3 days ago');
  });

  it('tells the Drafts about one Friend apart', () => {
    const one = draft('ana');
    const meetup = draft('ana', { meetupOn: '2026-12-20' });
    const edit = draft('ana', { editsNoteFrom: '2025-12-12' });
    const details = (which: typeof one, all: (typeof one)[]) =>
      draftDetails(which, all, now, ctx).join(' · ');
    const others = [meetup, edit, draft('ben')];
    expect(details(one, [one, ...others])).toBe('draft from yesterday');
    expect(details(one, [one, draft('ana'), ...others])).toBe(
      'draft from yesterday · spoke on 12 Dec',
    );
    expect(details(meetup, others)).toBe('draft from yesterday · meetup on 20 Dec');
    expect(details(edit, others)).toBe('draft from yesterday · editing the note from 12 Dec 2025');
  });
});
