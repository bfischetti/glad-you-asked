import { daysBetween, toLocalDate, type LocalDate } from './localDate';
import { MORNING_HOUR } from './notificationTiming';

/** A Birthday is stored as a kind, not as the English word, so that it can be translated. */
export type ImportantDateKind = 'birthday' | 'other';

/** A day and month, without a time or timezone: those could move it to the day before. */
export interface DayAndMonth {
  /** 1 to 12. */
  readonly month: number;
  readonly day: number;
}

export interface YearlyDate extends DayAndMonth {
  /** The year it first happened, if known. */
  readonly year: number | null;
}

/** On Home, and with "in 5 days" on the Brief, from this many days before. */
export const SOON_DAYS = 14;
export const FIRST_YEAR = 1900;

/** Without a year, February has 29. */
export function daysInMonth(month: number, year: number | null): number {
  if (month === 2) return year === null || isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const isLeapDay = ({ month, day }: DayAndMonth) => month === 2 && day === 29;

export function isRealDate({ month, day, year }: YearlyDate): boolean {
  return (
    [month, day, year ?? 0].every(Number.isInteger) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(month, year)
  );
}

/** The next time it comes round. Today counts. 29 February is on the 28th in other years. */
export function nextTime(date: DayAndMonth, today: LocalDate): LocalDate {
  const thisYear = yearOf(today);
  const next = inYear(date, thisYear);
  return next >= today ? next : inYear(date, thisYear + 1);
}

function inYear({ month, day }: DayAndMonth, year: number): LocalDate {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(year).padStart(4, '0')}-${two(month)}-${two(Math.min(day, daysInMonth(month, year)))}`;
}

const yearOf = (date: LocalDate) => Number(date.slice(0, 4));

export interface ComingDate {
  readonly next: LocalDate;
  /** 0 for today. */
  readonly daysUntil: number;
  /** The age or number of years it will be then; null when unknown or none. */
  readonly count: number | null;
}

export function comingDate(date: YearlyDate, today: LocalDate): ComingDate {
  const next = nextTime(date, today);
  const count = date.year === null ? 0 : yearOf(next) - date.year;
  return { next, daysUntil: daysBetween(today, next), count: count > 0 ? count : null };
}

/** With when each comes next: soonest first, ties by label. */
export function orderDates<D extends YearlyDate>(
  dates: readonly D[],
  today: LocalDate,
  labelOf: (date: D) => string,
): (D & ComingDate)[] {
  return dates
    .map((date) => ({ ...date, ...comingDate(date, today) }))
    .sort((a, b) => a.daysUntil - b.daysUntil || labelOf(a).localeCompare(labelOf(b)));
}

export type Upcoming<M, D> = { readonly meetup: M } | { readonly date: D };

/**
 * What is ahead on Home: Meetups, and Important dates from two weeks before. By day; on the same
 * day dates come first, by the Friend's name.
 */
export function upcomingOnHome<
  M extends { readonly startsAt: Date },
  D extends YearlyDate & { readonly friend: { readonly name: string } },
>(
  /** Soonest first. */
  meetups: readonly M[],
  dates: readonly D[],
  now: Date,
): Upcoming<M, D & ComingDate>[] {
  const soon = orderDates(dates, toLocalDate(now), ({ friend }) => friend.name)
    .filter(({ daysUntil }) => daysUntil <= SOON_DAYS)
    .map((date) => ({ day: date.next, order: 0, item: { date } }));
  const planned = meetups.map((meetup) => ({
    day: toLocalDate(meetup.startsAt),
    order: 1,
    item: { meetup },
  }));
  return [...soon, ...planned]
    .sort((a, b) => (a.day === b.day ? a.order - b.order : a.day < b.day ? -1 : 1))
    .map(({ item }) => item);
}

/** How the phone is told: every year, or at one moment. */
export type DateReminder = { readonly firesAt: Date } & (
  { readonly repeats: true; readonly month: number; readonly day: number } | { repeats: false }
);

/**
 * The reminder at 09:00 on the day; once that has passed, the next one. It repeats every year, so
 * it also comes if the app isn't opened for that long. A 29 February repeats on the 28th, except
 * when the next one is in a leap year: that can't repeat, as Android would go on to 1 March and
 * iOS would skip three years. It is set again each time the app opens.
 */
export function dateReminder(date: DayAndMonth, now: Date): DateReminder {
  const at = (year: number) => {
    const [, month = 0, day = 0] = inYear(date, year).split('-').map(Number);
    return { month, day, firesAt: new Date(year, month - 1, day, MORNING_HOUR) };
  };
  const thisYear = at(now.getFullYear());
  const next = thisYear.firesAt > now ? thisYear : at(now.getFullYear() + 1);
  return isLeapDay(next) ? { repeats: false, firesAt: next.firesAt } : { repeats: true, ...next };
}

/** Today's reminder once its time has come: the phone may be late in showing it. */
export function dueToday(date: DayAndMonth, now: Date): DateReminder | null {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const next = dateReminder(date, midnight);
  return next.firesAt <= now ? next : null;
}

/** What is wrong with the day or year typed so far; null for nothing, or if it is empty. */
export interface DateProblems {
  /** The month doesn't have that day. */
  readonly day: {
    readonly month: number;
    readonly year: number | null;
    readonly days: number;
  } | null;
  readonly year: { readonly min: number; readonly max: number } | null;
}

/** `date` is null until there is a month and a valid day, and the year is empty or valid. */
export function readDate(
  {
    month,
    day,
    year,
  }: { readonly month: number | null; readonly day: string; readonly year: string },
  today: LocalDate,
): { readonly date: YearlyDate | null; readonly problems: DateProblems } {
  const max = yearOf(today);
  const typedYear = /^\d{4}$/.test(year) ? Number(year) : NaN;
  const yearIsValid = typedYear >= FIRST_YEAR && typedYear <= max;
  const knownYear = yearIsValid ? typedYear : null;
  const problems: DateProblems = {
    year: year !== '' && !yearIsValid ? { min: FIRST_YEAR, max } : null,
    day:
      month !== null && day !== '' && !isRealDate({ month, day: Number(day), year: knownYear })
        ? { month, year: knownYear, days: daysInMonth(month, knownYear) }
        : null,
  };
  const isComplete = month !== null && day !== '' && !problems.day && !problems.year;
  return {
    date: isComplete ? { month, day: Number(day), year: knownYear } : null,
    problems,
  };
}
