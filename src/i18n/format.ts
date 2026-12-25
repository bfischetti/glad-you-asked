/**
 * The only place dates and times become text. Everything goes through `Intl` in the
 * owner's locale and clock setting; screens never pick a format (ESLint rejects
 * date formatting outside src/i18n). Only `Intl.DateTimeFormat` is used, which
 * Hermes supports; relative copy comes from i18n strings rather than
 * `Intl.RelativeTimeFormat`.
 */
import type { LastInTouchBucket } from '@/domain/lastInTouch';

import { t } from '.';

export interface FormatContext {
  /** BCP 47 tag used for formatting, e.g. `en-GB`; see `formattingLocale`. */
  locale: string;
  /** The device's 12/24 h setting; `null` leaves it to the locale. */
  uses24hourClock: boolean | null;
  /** IANA zone; omit for the device's own. */
  timeZone?: string;
  /** "Now", to decide whether to show the year; defaults to the current time. */
  now?: Date;
}

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function yearIn(instant: Date, timeZone: string | undefined): number {
  return Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone }).format(instant));
}

function dayMonth(instant: Date, locale: string, timeZone: string | undefined, withYear: boolean) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone,
  }).format(instant);
}

/**
 * A local calendar date (`YYYY-MM-DD`, e.g. a Note's Spoke on) as "12 Dec" / "Dec 12",
 * with the year only when it isn't the current year.
 */
export function formatLocalDate(value: string, ctx: FormatContext): string {
  const match = LOCAL_DATE.exec(value);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${value}"`);
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  // Noon UTC formatted in UTC: the calendar date can't shift with time zones.
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12));
  const thisYear = yearIn(ctx.now ?? new Date(), ctx.timeZone);
  return dayMonth(noonUtc, ctx.locale, 'UTC', y !== thisYear);
}

/** A day and month that come round every year, as "14 March" / "March 14". */
export function formatDayMonth(
  { month, day }: { readonly month: number; readonly day: number },
  ctx: FormatContext,
): string {
  // In a leap year, so that 29 February is a day too.
  return inUtc({ day: 'numeric', month: 'long' }, ctx, 2024, month, day);
}

/** "February", or "February 1990". */
export function formatMonth(month: number, year: number | null, ctx: FormatContext): string {
  return year === null
    ? inUtc({ month: 'long' }, ctx, 2024, month)
    : inUtc({ month: 'long', year: 'numeric' }, ctx, year, month);
}

/** The twelve months: "Jan" to read, "January" to say. */
export function monthNames(ctx: FormatContext): { short: string; long: string }[] {
  return Array.from({ length: 12 }, (_, index) => ({
    short: inUtc({ month: 'short' }, ctx, 2024, index + 1),
    long: inUtc({ month: 'long' }, ctx, 2024, index + 1),
  }));
}

/** Noon UTC formatted in UTC: the calendar date can't shift with time zones. */
function inUtc(
  options: Intl.DateTimeFormatOptions,
  { locale }: FormatContext,
  year: number,
  month: number,
  day = 1,
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

/** The local day of an instant (e.g. a Bullet's done_at) as "3 Jan", year only if not this year. */
export function formatDate(instant: Date, ctx: FormatContext): string {
  const withYear = yearIn(instant, ctx.timeZone) !== yearIn(ctx.now ?? new Date(), ctx.timeZone);
  return dayMonth(instant, ctx.locale, ctx.timeZone, withYear);
}

/** The local time of an instant (e.g. a Meetup start) as "20:00" or "8:00 PM". */
export function formatTime(instant: Date, ctx: FormatContext): string {
  return new Intl.DateTimeFormat(ctx.locale, {
    ...clockOptions(ctx.uses24hourClock),
    minute: '2-digit',
    timeZone: ctx.timeZone,
  }).format(instant);
}

function clockOptions(uses24hourClock: boolean | null): Intl.DateTimeFormatOptions {
  if (uses24hourClock === null) return { hour: 'numeric' };
  // hourCycle rather than hour12, which some engines turn into 24:05 just after midnight.
  return uses24hourClock
    ? { hour: '2-digit', hourCycle: 'h23' }
    : { hour: 'numeric', hourCycle: 'h12' };
}

/** A Last in touch bucket as copy: "today", "yesterday", "3 weeks ago", "over a year ago". */
export function formatRelativeDay(bucket: LastInTouchBucket): string {
  switch (bucket.unit) {
    case 'today':
      return t('date.relative.today');
    case 'yesterday':
      return t('date.relative.yesterday');
    case 'days':
      return t('date.relative.daysAgo', { count: bucket.count });
    case 'weeks':
      return t('date.relative.weeksAgo', { count: bucket.count });
    case 'months':
      return t('date.relative.monthsAgo', { count: bucket.count });
    case 'years':
      // docs/design/copy.md: past 12 months it's "over a year ago", not a count.
      return t('date.overAYearAgo');
  }
}

/** "in touch 3 weeks ago". */
export function formatInTouch(bucket: LastInTouchBucket): string {
  return t('date.inTouch', { relative: formatRelativeDay(bucket) });
}

/**
 * The locale to format dates in: the UI language with the device's region, so month names
 * match the surrounding copy. Many pairs don't exist (`en-AR`), and `Intl` would quietly
 * use plain `en`, which is US order. Those get international English: "12 Dec".
 */
export function formattingLocale(uiLanguage: string, region: string | null): string {
  const international = `${uiLanguage}-001`;
  if (!region) return international;
  const candidate = `${uiLanguage}-${region}`;
  try {
    const { locale } = new Intl.DateTimeFormat(candidate).resolvedOptions();
    return locale === candidate ? candidate : international;
  } catch {
    return international;
  }
}

/** The local weekday and day of the month of an instant, e.g. "Sat 28" / "28 Sat". */
export function formatWeekdayDay(instant: Date, ctx: FormatContext): string {
  return new Intl.DateTimeFormat(ctx.locale, {
    weekday: 'short',
    day: 'numeric',
    timeZone: ctx.timeZone,
  }).format(instant);
}

/** The local day of an instant with its weekday, e.g. "Sat 28 Dec", year only if not this year. */
export function formatWeekdayDate(instant: Date, ctx: FormatContext): string {
  const withYear = yearIn(instant, ctx.timeZone) !== yearIn(ctx.now ?? new Date(), ctx.timeZone);
  return new Intl.DateTimeFormat(ctx.locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: ctx.timeZone,
  }).format(instant);
}
