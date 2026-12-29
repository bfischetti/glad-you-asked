import {
  isLeapDay,
  SOON_DAYS,
  type ComingDate,
  type DateProblems,
  type DayAndMonth,
  type ImportantDateKind,
} from '@/domain/importantDate';
import { lastInTouchBucket } from '@/domain/lastInTouch';
import { daysBetween, toLocalDate, type LocalDate } from '@/domain/localDate';

import {
  afterNotificationTime,
  beforeNotificationTime,
  MORNING_HOUR,
  type AfterTiming,
  type BeforeTiming,
} from '@/domain/notificationTiming';

import { t } from '.';
import {
  formatDate,
  formatDayMonth,
  formatLocalDate,
  formatMonth,
  formatRelativeDay,
  formatTime,
  formatWeekdayDate,
  formatWeekdayDay,
  type FormatContext,
} from './format';

/** The Spoke on chip: "Today", "Yesterday", then "12 Dec" (with the year if not this one). */
export function spokeOnLabel(spokeOn: LocalDate, today: LocalDate, ctx: FormatContext): string {
  const days = daysBetween(spokeOn, today);
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.yesterday');
  return formatLocalDate(spokeOn, ctx);
}

/** A Friend row's second line: "in touch 3 weeks ago", "no notes yet", or both. */
export function friendDetail(
  friend: { readonly lastInTouch: LocalDate | null; readonly hasNotes: boolean },
  today: LocalDate,
): string {
  if (friend.lastInTouch === null) return t('date.noNotesYet');
  const relative = formatRelativeDay(lastInTouchBucket(friend.lastInTouch, today));
  return friend.hasNotes ? t('date.inTouch', { relative }) : t('date.inTouchNoNotes', { relative });
}

/**
 * What the snackbar says after Capture for `friends` Friends, of whom `saved` got a Note.
 * Null when none did.
 */
export function notesSavedMessage(saved: number, friends: number): string | null {
  if (saved === 0) return null;
  return friends === 1 ? t('snackbar.noteSaved') : t('snackbar.notesSaved', { count: saved });
}

/** Under Spoke on in Capture: "Draft from yesterday". */
export function draftFromLabel(changedAt: Date, now: Date): string {
  const relative = formatRelativeDay(lastInTouchBucket(toLocalDate(changedAt), toLocalDate(now)));
  return t('capture.draftFrom', { relative });
}

interface DraftToLabel {
  readonly friend: { readonly id: string };
  readonly changedAt: Date;
  readonly spokeOn: LocalDate;
  readonly editsNoteFrom: LocalDate | null;
  readonly meetupOn: LocalDate | null;
}

/** A Draft's second line on Home: "draft from yesterday", then what tells it from the others. */
export function draftDetails(
  draft: DraftToLabel,
  all: readonly DraftToLabel[],
  now: Date,
  ctx: FormatContext,
): string[] {
  const relative = formatRelativeDay(
    lastInTouchBucket(toLocalDate(draft.changedAt), toLocalDate(now)),
  );
  const from = t('home.draftFrom', { relative });
  const date = (day: LocalDate) => ({ date: formatLocalDate(day, { ...ctx, now }) });
  if (draft.editsNoteFrom !== null)
    return [from, t('home.draftEditing', date(draft.editsNoteFrom))];
  if (draft.meetupOn !== null) return [from, t('home.draftMeetup', date(draft.meetupOn))];
  const twins = all.filter(
    ({ friend, editsNoteFrom, meetupOn }) =>
      friend.id === draft.friend.id && editsNoteFrom === null && meetupOn === null,
  );
  return twins.length > 1 ? [from, t('home.draftSpokeOn', date(draft.spokeOn))] : [from];
}

/** The top of a Note: "Spoke on 12 Dec", with the place for a Meetup that has one. */
export function noteHeading(
  note: { readonly spokeOn: LocalDate; readonly place?: string | null },
  ctx: FormatContext,
): string {
  const date = formatLocalDate(note.spokeOn, ctx);
  return note.place
    ? t('brief.note.spokeOnPlace', { date, place: note.place })
    : t('date.spokeOn', { date });
}

/** "done 3 Jan", from a Bullet's stored done_at. */
export function doneLabel(doneAt: string, ctx: FormatContext): string {
  return t('date.done', { date: formatDate(new Date(doneAt), ctx) });
}

/** An open item's second line: "12 Dec", or "from 4 Jul" once it's faded. */
export function openItemDetail(
  item: { readonly spokeOn: LocalDate; readonly faded: boolean },
  ctx: FormatContext,
): string {
  const date = formatLocalDate(item.spokeOn, ctx);
  return item.faded ? t('date.from', { date }) : date;
}

/**
 * A day in Upcoming: "Today", "Tomorrow", "Sat 28" within a week, then "3 Jan". With the year if
 * it isn't this one, unless `neverYear`: for days too near to need it.
 */
export function upcomingDayLabel(
  startsAt: Date,
  now: Date,
  ctx: FormatContext,
  { neverYear = false }: { readonly neverYear?: boolean } = {},
): string {
  const days = daysBetween(toLocalDate(now), toLocalDate(startsAt));
  if (days <= 0) return t('common.today');
  if (days === 1) return t('common.tomorrow');
  if (days < 7) return formatWeekdayDay(startsAt, ctx);
  return formatDate(startsAt, { ...ctx, now: neverYear ? startsAt : now });
}

interface LabelledDate {
  readonly kind: ImportantDateKind;
  readonly label: string | null;
}

/** "Birthday", or what the owner called it. */
export function importantDateLabel({ kind, label }: LabelledDate): string {
  return kind === 'birthday' ? t('dates.birthday') : (label ?? '');
}

/** "turns 35" for a Birthday, "5 years" for any other; null when unknown. */
function yearsLabel({ kind, count }: LabelledDate & Pick<ComingDate, 'count'>): string | null {
  if (count === null) return null;
  return kind === 'birthday' ? t('dates.turns', { count }) : t('dates.years', { count });
}

/** An Important date's second line on the Brief: "in 5 days", "turns 35", both or neither. */
export function importantDateDetails(date: LabelledDate & ComingDate): string[] {
  const { daysUntil } = date;
  const soon =
    daysUntil > SOON_DAYS
      ? null
      : daysUntil === 0
        ? t('dates.today')
        : daysUntil === 1
          ? t('dates.tomorrow')
          : t('dates.inDays', { count: daysUntil });
  return [soon, yearsLabel(date)].filter((part) => part !== null);
}

/** An Important date in Upcoming: whose, and then what and how many years. */
export function upcomingDateLabels(
  date: LabelledDate & ComingDate & { readonly friend: { readonly name: string } },
): { title: string; details: string[] } {
  const { name } = date.friend;
  const years = yearsLabel(date);
  const details = years === null ? [] : [years];
  return date.kind === 'birthday'
    ? { title: t('dates.birthdayOf', { name }), details }
    : { title: name, details: [importantDateLabel(date), ...details] };
}

/** "14 March · Reminder at 09:00 on the day, every year", with a line more for 29 February. */
export function dateReminderPreview(date: DayAndMonth, ctx: FormatContext): string {
  const preview = t('dates.preview', {
    date: formatDayMonth(date, ctx),
    time: formatTime(new Date(2024, 0, 1, MORNING_HOUR), ctx),
  });
  if (!isLeapDay(date)) return preview;
  const leapDay = formatDayMonth(date, ctx);
  const dayBefore = formatDayMonth({ month: 2, day: 28 }, ctx);
  return `${preview}\n${t('dates.previewLeapDay', { leapDay, dayBefore })}`;
}

/** "April has 30 days." */
export function badDayMessage(
  { month, year, days }: NonNullable<DateProblems['day']>,
  ctx: FormatContext,
): string {
  return t('dates.badDay', { month: formatMonth(month, year, ctx), count: days });
}

/** As text, or it could be written "1,900". */
export function badYearMessage({ min, max }: NonNullable<DateProblems['year']>): string {
  return t('dates.badYear', { min: String(min), max: String(max) });
}

/** When a Meetup is, in full: "Today, 20:00", "Sat 28 Dec, 13:30". Past ones have their date. */
export function meetupTitle(startsAt: Date, now: Date, ctx: FormatContext): string {
  const days = daysBetween(toLocalDate(now), toLocalDate(startsAt));
  const day =
    days === 0
      ? t('common.today')
      : days === 1
        ? t('common.tomorrow')
        : formatWeekdayDate(startsAt, { ...ctx, now });
  return t('combined.title', { day, time: formatTime(startsAt, ctx) });
}

/**
 * When a backup was made: "Today at 14:32", "Yesterday at 09:10", then "12 Dec at 14:32".
 * `inline` is for the middle of a sentence: "today at 14:32".
 */
export function backupWhen(
  madeAt: Date,
  now: Date,
  ctx: FormatContext,
  { inline = false }: { readonly inline?: boolean } = {},
): string {
  const time = formatTime(madeAt, ctx);
  const days = daysBetween(toLocalDate(madeAt), toLocalDate(now));
  if (days === 0) return t(inline ? 'backup.whenTodayInline' : 'backup.whenToday', { time });
  if (days === 1)
    return t(inline ? 'backup.whenYesterdayInline' : 'backup.whenYesterday', { time });
  return t('backup.whenDate', { date: formatDate(madeAt, { ...ctx, now }), time });
}

/** A Meetup's Friends in one line: at most two names, then "+N" for the rest. */
export function attendeeNames(names: readonly string[]): string {
  const [a = '', b] = names;
  if (b === undefined) return a;
  return names.length === 2
    ? t('common.namesTwo', { a, b })
    : t('common.namesMore', { a, b, count: names.length - 2 });
}

/** When a Meetup's notifications will come: "Reminder at 18:00 · Note prompt at 23:00". */
export function reminderPreview(
  {
    startsAt,
    timings,
    now,
  }: {
    readonly startsAt: Date;
    readonly timings: { readonly before: BeforeTiming; readonly after: AfterTiming };
    readonly now: Date;
  },
  ctx: FormatContext,
): string {
  const before = beforeNotificationTime({ startsAt, timing: timings.before, now });
  const afterTime = afterNotificationTime({ startsAt, timing: timings.after });
  const after = {
    after: formatTime(afterTime, ctx),
    date: formatDate(afterTime, { ...ctx, now }),
  };
  // On the Meetup's own day the time is enough. "Tomorrow" is only right for one that is today.
  const day =
    toLocalDate(afterTime) === toLocalDate(startsAt)
      ? 'sameDay'
      : daysBetween(toLocalDate(now), toLocalDate(afterTime)) === 1
        ? 'tomorrow'
        : 'later';
  if (before === null) {
    const key = {
      sameDay: 'meetup.previewTooSoon',
      tomorrow: 'meetup.previewTooSoonNextDay',
      later: 'meetup.previewTooSoonOnDate',
    } as const;
    return t(key[day], after);
  }
  const key = {
    sameDay: 'meetup.preview',
    tomorrow: 'meetup.previewNextDay',
    later: 'meetup.previewOnDate',
  } as const;
  return t(key[day], { before: formatTime(before, ctx), ...after });
}
