import {
  comingDate,
  dateReminder,
  dueToday,
  daysInMonth,
  isRealDate,
  nextTime,
  orderDates,
  readDate,
} from '../importantDate';

const TODAY = '2026-12-23';
const birthday = { month: 3, day: 14, year: 1992 };
const leapDay = { month: 2, day: 29, year: null };

describe('the next time a date comes round', () => {
  it.each([
    ['later this year', { month: 12, day: 31 }, '2026-12-31'],
    ['today', { month: 12, day: 23 }, '2026-12-23'],
    ['yesterday, so next year', { month: 12, day: 22 }, '2027-12-22'],
    ['over the end of the year', { month: 1, day: 1 }, '2027-01-01'],
  ])('is %s', (_, date, next) => {
    expect(nextTime(date, TODAY)).toBe(next);
  });

  it.each([
    ['2026-12-23', '2027-02-28'],
    ['2027-02-28', '2027-02-28'],
    // The day after, the next one is in a leap year.
    ['2027-03-01', '2028-02-29'],
    ['2028-02-28', '2028-02-29'],
    ['2028-02-29', '2028-02-29'],
    ['2028-03-01', '2029-02-28'],
    // Not a leap year, although it can be divided by four.
    ['2100-01-01', '2100-02-28'],
  ])('of 29 February, seen from %s, is %s', (today, next) => {
    expect(nextTime(leapDay, today)).toBe(next);
  });

  it('counts days across a change of clocks, and from today', () => {
    // The clocks change on 14 March 2027 in the timezone of the tests.
    expect(comingDate(birthday, '2027-03-09').daysUntil).toBe(5);
    expect(comingDate({ month: 3, day: 20, year: null }, '2027-03-09').daysUntil).toBe(11);
    expect(comingDate(birthday, '2027-03-14').daysUntil).toBe(0);
  });
});

describe('the age or number of years', () => {
  it('is the one of the next time', () => {
    expect(comingDate(birthday, TODAY).count).toBe(35);
    expect(comingDate(birthday, '2027-03-14').count).toBe(35);
    expect(comingDate(birthday, '2027-03-15').count).toBe(36);
  });

  it('is none without a year, or in the first one', () => {
    expect(comingDate({ ...birthday, year: null }, TODAY).count).toBeNull();
    expect(comingDate({ month: 12, day: 30, year: 2026 }, TODAY).count).toBeNull();
    expect(comingDate({ month: 12, day: 20, year: 2026 }, TODAY).count).toBe(1);
  });
});

it('orders dates by when they come next, then by label', () => {
  const date = (label: string, month: number, day: number) => ({ label, month, day, year: null });
  const dates = [date('c', 12, 22), date('b', 1, 2), date('a', 1, 2), date('d', 12, 23)];
  const ordered = orderDates(dates, TODAY, ({ label }) => label);
  expect(ordered.map(({ label }) => label)).toEqual(['d', 'a', 'b', 'c']);
  expect(ordered[0]).toMatchObject({ next: TODAY, daysUntil: 0, count: null });
});

describe('the reminder', () => {
  const at = (year: number, month: number, day: number, hour = 9, minute = 0) =>
    new Date(year, month - 1, day, hour, minute);

  it.each([
    ['before 09:00 on the day', at(2027, 3, 14, 8, 59), at(2027, 3, 14)],
    ['at 09:00', at(2027, 3, 14), at(2028, 3, 14)],
    ['after it', at(2027, 3, 14, 15), at(2028, 3, 14)],
    ['the year before', at(2026, 12, 23, 15), at(2027, 3, 14)],
  ])('is at 09:00 on the phone, every year; set %s', (_, now, firesAt) => {
    expect(dateReminder(birthday, now)).toEqual({ repeats: true, month: 3, day: 14, firesAt });
  });

  it('is on 28 February for the 29th, but on the 29th itself in a leap year', () => {
    expect(dateReminder(leapDay, at(2026, 12, 23))).toEqual({
      repeats: true,
      month: 2,
      day: 28,
      firesAt: at(2027, 2, 28),
    });
    const inLeapYear = { repeats: false, firesAt: at(2028, 2, 29) };
    expect(dateReminder(leapDay, at(2027, 2, 28, 10))).toEqual(inLeapYear);
    expect(dateReminder(leapDay, at(2028, 2, 28, 10))).toEqual(inLeapYear);
    expect(dateReminder(leapDay, at(2028, 2, 29, 10)).firesAt).toEqual(at(2029, 2, 28));
  });
});

describe('the one due today', () => {
  it.each([
    ['before 09:00', new Date(2027, 2, 14, 8, 59), null],
    ['at 09:00', new Date(2027, 2, 14, 9), 2027],
    ['at the end of the day', new Date(2027, 2, 14, 23, 59), 2027],
    ['the day after', new Date(2027, 2, 15), null],
  ])('%s', (_, now, year) => {
    expect(dueToday(birthday, now)?.firesAt ?? null).toEqual(year && new Date(year, 2, 14, 9));
  });

  it('is on 28 February for the 29th, except in a leap year', () => {
    expect(dueToday(leapDay, new Date(2027, 1, 28, 10))).toMatchObject({ repeats: true, day: 28 });
    expect(dueToday(leapDay, new Date(2028, 1, 28, 10))).toBeNull();
    expect(dueToday(leapDay, new Date(2028, 1, 29, 10))).toMatchObject({ repeats: false });
  });
});

describe('reading the form', () => {
  const read = (month: number | null, day: string, year = '') =>
    readDate({ month, day, year }, TODAY);
  const fine = { day: null, year: null };

  it('gives the date once there is a month and a day, with a year or without', () => {
    expect(read(3, '14')).toEqual({ date: { ...birthday, year: null }, problems: fine });
    expect(read(3, '14', '1992')).toEqual({ date: birthday, problems: fine });
    expect(read(3, '05').date?.day).toBe(5);
    expect(read(2, '29', '1992').date).toEqual({ month: 2, day: 29, year: 1992 });
  });

  it('says nothing about what is still empty', () => {
    expect(read(null, '14')).toEqual({ date: null, problems: fine });
    expect(read(3, '')).toEqual({ date: null, problems: fine });
  });

  it.each([
    ['31 April', 4, '31', '', { month: 4, year: null, days: 30 }],
    ['0 March', 3, '0', '', { month: 3, year: null, days: 31 }],
    ['30 February', 2, '30', '', { month: 2, year: null, days: 29 }],
    ['29 February 1990', 2, '29', '1990', { month: 2, year: 1990, days: 28 }],
  ])('knows there is no %s', (_, month, day, year, problem) => {
    expect(read(month, day, year)).toEqual({ date: null, problems: { day: problem, year: null } });
  });

  it.each(['199', '1899', '2027', '0'])('refuses the year %s', (year) => {
    expect(read(3, '14', year)).toEqual({
      date: null,
      problems: { day: null, year: { min: 1900, max: 2026 } },
    });
  });

  it('allows 29 February while the year is not complete', () => {
    expect(read(2, '29', '19').problems.day).toBeNull();
  });
});

it('knows how long months are, and which dates are real', () => {
  expect([1, 4, 2].map((month) => daysInMonth(month, 1990))).toEqual([31, 30, 28]);
  expect([1900, 2000, 2024].map((year) => daysInMonth(2, year))).toEqual([28, 29, 29]);
  expect(isRealDate({ month: 13, day: 1, year: null })).toBe(false);
  expect(isRealDate({ month: 1.5, day: 1, year: null })).toBe(false);
});
