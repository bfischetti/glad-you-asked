const DEFAULT_LATEST_HOUR = 22;
const DEFAULT_TOMORROW_HOUR = 19;

/**
 * The start a new Meetup is offered: an hour after the next full hour (17:20 → 19:00), or
 * tomorrow at 19:00 when that would be later than 22:00.
 */
export function defaultMeetupStart(now: Date): Date {
  const hour = now.getHours() + 2;
  return hour <= DEFAULT_LATEST_HOUR ? atHour(now, hour) : atHour(now, DEFAULT_TOMORROW_HOUR, 1);
}

function atHour(day: Date, hour: number, addDays = 0): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + addDays, hour);
}

/** A Meetup is upcoming until its start has passed; from then on it counts as in touch. */
export function isUpcoming(startsAt: Date, now: Date): boolean {
  return startsAt.getTime() >= now.getTime();
}

/** The same time of day on another date, on the phone's wall clock. */
export function withDate(start: Date, date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    start.getHours(),
    start.getMinutes(),
  );
}

/** The same date at another time of day, on the phone's wall clock. */
export function withTime(start: Date, time: Date): Date {
  return new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate(),
    time.getHours(),
    time.getMinutes(),
  );
}

export interface Attendance {
  readonly friendId: string;
  /** 0 for the Friend picked first. */
  readonly position: number;
}

export interface AttendeeChanges {
  readonly add: Attendance[];
  readonly remove: string[];
  readonly move: Attendance[];
}

/**
 * What to change so the attendees become `next`, in that order. Whoever stays is never
 * removed, not even to be put back: removing a Friend detaches their Note (ADR-0001).
 */
export function attendeeChanges(
  current: readonly Attendance[],
  next: readonly string[],
): AttendeeChanges {
  const positions = new Map(current.map(({ friendId, position }) => [friendId, position]));
  const wanted = next.map((friendId, position) => ({ friendId, position }));
  return {
    add: wanted.filter(({ friendId }) => !positions.has(friendId)),
    remove: current.map(({ friendId }) => friendId).filter((id) => !next.includes(id)),
    move: wanted.filter(
      ({ friendId, position }) => positions.has(friendId) && positions.get(friendId) !== position,
    ),
  };
}
