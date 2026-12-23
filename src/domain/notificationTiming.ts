/** Settings choices for the notification before a Meetup. */
export type BeforeTiming = '1h' | '2h' | '3h' | 'morning';
/** Settings choices for the notification after a Meetup. */
export type AfterTiming = '1h' | '2h' | '3h' | 'nextMorning';

export const DEFAULT_BEFORE_TIMING: BeforeTiming = '2h';
export const DEFAULT_AFTER_TIMING: AfterTiming = '3h';

/** 09:00 on the phone's wall clock: "morning", and the earliest a before notification waits for. */
export const MORNING_HOUR = 9;
/** 23:00 on the phone's wall clock: an after notification later than this waits for the morning. */
export const EVENING_CUTOFF_HOUR = 23;

const MS_PER_HOUR = 60 * 60 * 1000;
const OFFSET_HOURS = { '1h': 1, '2h': 2, '3h': 3 } as const;

/**
 * When the before notification fires, or null if that moment is not after `now`.
 * It is never at or after the start of the Meetup.
 */
export function beforeNotificationTime({
  startsAt,
  timing,
  now,
}: {
  readonly startsAt: Date;
  readonly timing: BeforeTiming;
  readonly now: Date;
}): Date | null {
  const morning = atHour(startsAt, MORNING_HOUR);
  const offset = addHours(startsAt, -OFFSET_HOURS[timing === 'morning' ? '2h' : timing]);

  let time: Date;
  if (morning >= startsAt) time = offset;
  else if (timing === 'morning' || offset < morning) time = morning;
  else time = offset;

  return time > now ? time : null;
}

/** When the after notification fires. */
export function afterNotificationTime({
  startsAt,
  timing,
}: {
  readonly startsAt: Date;
  readonly timing: AfterTiming;
}): Date {
  const nextMorning = atHour(startsAt, MORNING_HOUR, 1);
  if (timing === 'nextMorning') return nextMorning;
  const offset = addHours(startsAt, OFFSET_HOURS[timing]);
  return offset > atHour(startsAt, EVENING_CUTOFF_HOUR) ? nextMorning : offset;
}

/** Real elapsed hours, whatever the clocks do in between. */
function addHours(instant: Date, hours: number): Date {
  return new Date(instant.getTime() + hours * MS_PER_HOUR);
}

/** A wall-clock hour on the phone, on the instant's local date or `daysLater`. */
function atHour(instant: Date, hour: number, daysLater = 0): Date {
  return new Date(instant.getFullYear(), instant.getMonth(), instant.getDate() + daysLater, hour);
}
