import {
  formatDate,
  formatInTouch,
  formatLocalDate,
  formatRelativeDay,
  formatTime,
  formattingLocale,
  type FormatContext,
} from '../format';

/** Intl uses narrow/no-break spaces before AM/PM; compare as plain spaces. */
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

const now = new Date('2026-12-23T12:00:00Z');
const gb24: FormatContext = {
  locale: 'en-GB',
  uses24hourClock: true,
  timeZone: 'Europe/London',
  now,
};
const gb12: FormatContext = { ...gb24, uses24hourClock: false };
const us12: FormatContext = {
  locale: 'en-US',
  uses24hourClock: false,
  timeZone: 'America/New_York',
  now,
};
const us24: FormatContext = { ...us12, uses24hourClock: true };

describe('formatLocalDate (Spoke on)', () => {
  it('formats a date in this year as a short day and month, in the locale order', () => {
    expect(formatLocalDate('2026-12-12', gb24)).toBe('12 Dec');
    expect(formatLocalDate('2026-12-12', us12)).toBe('Dec 12');
  });

  it('adds the year only when it is not the current year', () => {
    expect(formatLocalDate('2025-12-12', gb24)).toBe('12 Dec 2025');
    expect(formatLocalDate('2025-12-12', us12)).toBe('Dec 12, 2025');
  });

  it('keeps the calendar date whatever the time zone', () => {
    const tokyo = { ...gb24, timeZone: 'Asia/Tokyo' };
    const honolulu = { ...gb24, timeZone: 'Pacific/Honolulu' };
    expect(formatLocalDate('2026-03-01', tokyo)).toBe('1 Mar');
    expect(formatLocalDate('2026-03-01', honolulu)).toBe('1 Mar');
  });

  it('decides the current year in the device time zone', () => {
    // 2027-01-01 05:00 in Tokyo is still 2026 in New York.
    const newYear = new Date('2026-12-31T20:00:00Z');
    expect(formatLocalDate('2027-01-01', { ...gb24, timeZone: 'Asia/Tokyo', now: newYear })).toBe(
      '1 Jan',
    );
    expect(
      formatLocalDate('2027-01-01', { ...gb24, timeZone: 'America/New_York', now: newYear }),
    ).toBe('1 Jan 2027');
  });

  it('rejects a value that is not YYYY-MM-DD', () => {
    expect(() => formatLocalDate('2026-12-1', gb24)).toThrow(/YYYY-MM-DD/);
  });
});

describe('formatDate (an instant, e.g. "done 3 Jan")', () => {
  it('formats the local day of an instant', () => {
    // 23:30 UTC on 2 Jan is already 3 Jan in Tokyo.
    const doneAt = new Date('2027-01-02T23:30:00Z');
    const jan = new Date('2027-01-05T12:00:00Z');
    expect(formatDate(doneAt, { ...gb24, now: jan })).toBe('2 Jan');
    expect(formatDate(doneAt, { ...gb24, now: jan, timeZone: 'Asia/Tokyo' })).toBe('3 Jan');
    expect(formatDate(doneAt, { ...us12, now: jan })).toBe('Jan 2');
  });

  it('adds the year for another year', () => {
    expect(formatDate(new Date('2025-06-10T12:00:00Z'), gb24)).toBe('10 Jun 2025');
    expect(formatDate(new Date('2025-06-10T12:00:00Z'), us12)).toBe('Jun 10, 2025');
  });
});

describe('formatTime (Meetup times)', () => {
  const eight = new Date('2026-12-23T20:00:00Z'); // 20:00 in London

  it('uses a 24 h clock when the device does', () => {
    expect(formatTime(eight, gb24)).toBe('20:00');
    expect(formatTime(new Date('2026-12-24T01:00:00Z'), us24)).toBe('20:00');
  });

  it('uses a 12 h clock when the device does', () => {
    expect(plain(formatTime(new Date('2026-12-24T01:00:00Z'), us12))).toBe('8:00 PM');
    expect(plain(formatTime(eight, gb12)).toLowerCase()).toBe('8:00 pm');
  });

  it('formats morning times without a leading zero on a 12 h clock', () => {
    expect(plain(formatTime(new Date('2026-12-23T14:05:00Z'), us12))).toBe('9:05 AM');
    expect(formatTime(new Date('2026-12-23T09:05:00Z'), gb24)).toBe('09:05');
  });
});

describe('formatTime just after midnight', () => {
  const midnight = new Date('2026-12-23T00:05:00Z'); // 00:05 in London

  it('reads 00:05 on a 24 h clock and 12:05 on a 12 h one', () => {
    expect(formatTime(midnight, gb24)).toBe('00:05');
    expect(plain(formatTime(midnight, gb12)).toLowerCase()).toBe('12:05 am');
    expect(formatTime(new Date('2026-12-23T05:05:00Z'), us24)).toBe('00:05');
    expect(plain(formatTime(new Date('2026-12-23T05:05:00Z'), us12))).toBe('12:05 AM');
  });
});

it('formatTime leaves the clock to the locale when the device gives no setting', () => {
  const nineAtNight = new Date('2026-12-23T21:30:00Z');
  const utc = { uses24hourClock: null, timeZone: 'UTC' };
  expect(formatTime(nineAtNight, { ...utc, locale: 'en-GB' })).toBe('21:30');
  expect(plain(formatTime(nineAtNight, { ...utc, locale: 'en-US' }))).toBe('9:30 PM');
});

describe('formatRelativeDay and formatInTouch (Last in touch buckets)', () => {
  it.each([
    [{ unit: 'today' }, 'today'],
    [{ unit: 'yesterday' }, 'yesterday'],
    [{ unit: 'days', count: 4 }, '4 days ago'],
    [{ unit: 'weeks', count: 1 }, '1 week ago'],
    [{ unit: 'weeks', count: 3 }, '3 weeks ago'],
    [{ unit: 'months', count: 1 }, '1 month ago'],
    [{ unit: 'months', count: 2 }, '2 months ago'],
    [{ unit: 'years', count: 1 }, 'over a year ago'],
    [{ unit: 'years', count: 4 }, 'over a year ago'],
  ] as const)('formats %j as "%s"', (bucket, expected) => {
    expect(formatRelativeDay(bucket)).toBe(expected);
  });

  it('wraps the bucket in the in-touch copy', () => {
    expect(formatInTouch({ unit: 'today' })).toBe('in touch today');
    expect(formatInTouch({ unit: 'yesterday' })).toBe('in touch yesterday');
    expect(formatInTouch({ unit: 'weeks', count: 3 })).toBe('in touch 3 weeks ago');
  });
});

describe('formattingLocale', () => {
  it('uses the device locale when it matches the UI language', () => {
    expect(formattingLocale('en', 'en-GB')).toBe('en-GB');
    expect(formattingLocale('en', 'en-US')).toBe('en-US');
  });

  it('keeps the UI language with the device region otherwise, so month names match the UI', () => {
    expect(formattingLocale('en', 'es-AR')).toBe('en-AR');
    expect(formattingLocale('en', 'de-DE')).toBe('en-DE');
  });

  it('falls back to the UI language without a usable region', () => {
    expect(formattingLocale('en', 'es')).toBe('en');
    expect(formattingLocale('en', 'not a locale')).toBe('en');
  });
});
