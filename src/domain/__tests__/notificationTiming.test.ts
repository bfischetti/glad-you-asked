import {
  afterNotificationTime,
  beforeNotificationTime,
  DEFAULT_AFTER_TIMING,
  DEFAULT_BEFORE_TIMING,
  EVENING_CUTOFF_HOUR,
  MORNING_HOUR,
  type AfterTiming,
  type BeforeTiming,
} from '../notificationTiming';

/** A wall-clock time in December 2026, on the phone. */
const dec = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const longBefore = dec(1, 12);

const before = (timing: BeforeTiming, startsAt: Date, now = longBefore) =>
  beforeNotificationTime({ startsAt, timing, now });
const after = (timing: AfterTiming, startsAt: Date) => afterNotificationTime({ startsAt, timing });

describe('constants', () => {
  it('match the decided defaults', () => {
    expect(DEFAULT_BEFORE_TIMING).toBe('2h');
    expect(DEFAULT_AFTER_TIMING).toBe('3h');
    expect(MORNING_HOUR).toBe(9);
    expect(EVENING_CUTOFF_HOUR).toBe(23);
  });
});

describe('beforeNotificationTime', () => {
  it.each<[BeforeTiming, Date]>([
    ['1h', dec(12, 19)],
    ['2h', dec(12, 18)],
    ['3h', dec(12, 17)],
    ['morning', dec(12, 9)],
  ])('%s before a Meetup at 20:00', (timing, expected) => {
    expect(before(timing, dec(12, 20))).toEqual(expected);
  });

  it('waits until 09:00 when the offset lands earlier', () => {
    expect(before('2h', dec(12, 10))).toEqual(dec(12, 9));
    expect(before('3h', dec(12, 11, 59))).toEqual(dec(12, 9));
    expect(before('1h', dec(12, 9, 30))).toEqual(dec(12, 9));
  });

  it('keeps the offset when 09:00 is after the start', () => {
    expect(before('2h', dec(12, 8, 30))).toEqual(dec(12, 6, 30));
    expect(before('1h', dec(12, 8, 30))).toEqual(dec(12, 7, 30));
    expect(before('3h', dec(12, 8, 30))).toEqual(dec(12, 5, 30));
  });

  it('never fires at the start itself when the Meetup is at exactly 09:00', () => {
    expect(before('2h', dec(12, 9))).toEqual(dec(12, 7));
  });

  it('can fall on the previous day for a Meetup just after midnight', () => {
    expect(before('2h', dec(12, 0, 30))).toEqual(dec(11, 22, 30));
  });

  it('falls back to 2 h before when morning is at or after the start', () => {
    expect(before('morning', dec(12, 9))).toEqual(dec(12, 7));
    expect(before('morning', dec(12, 8, 30))).toEqual(dec(12, 6, 30));
    expect(before('morning', dec(12, 9, 1))).toEqual(dec(12, 9));
  });

  it('is null when the time is not after now', () => {
    expect(before('2h', dec(12, 20), dec(12, 17, 59))).toEqual(dec(12, 18));
    expect(before('2h', dec(12, 20), dec(12, 18))).toBeNull();
    expect(before('2h', dec(12, 20), dec(12, 19))).toBeNull();
    expect(before('morning', dec(12, 20), dec(12, 10))).toBeNull();
  });
});

describe('afterNotificationTime', () => {
  it.each<[AfterTiming, Date]>([
    ['1h', dec(12, 20)],
    ['2h', dec(12, 21)],
    ['3h', dec(12, 22)],
    ['nextMorning', dec(13, 9)],
  ])('%s after a Meetup at 19:00', (timing, expected) => {
    expect(after(timing, dec(12, 19))).toEqual(expected);
  });

  it('keeps exactly 23:00', () => {
    expect(after('3h', dec(12, 20))).toEqual(dec(12, 23));
    expect(after('1h', dec(12, 22))).toEqual(dec(12, 23));
  });

  it('moves to 09:00 the next day when later than 23:00', () => {
    expect(after('3h', dec(12, 20, 1))).toEqual(dec(13, 9));
    expect(after('3h', dec(12, 21))).toEqual(dec(13, 9));
    expect(after('1h', dec(12, 23, 30))).toEqual(dec(13, 9));
  });

  it('moves to 09:00 the same morning when it lands after midnight', () => {
    expect(after('3h', dec(12, 0, 30))).toEqual(dec(12, 9));
    expect(after('1h', dec(12, 7, 59))).toEqual(dec(12, 9));
  });

  it('keeps exactly 09:00 and later', () => {
    expect(after('3h', dec(12, 6))).toEqual(dec(12, 9));
    expect(after('3h', dec(12, 6, 1))).toEqual(dec(12, 9, 1));
  });

  it('keeps an evening time before 23:00', () => {
    expect(after('3h', dec(12, 19, 30))).toEqual(dec(12, 22, 30));
  });

  it('waits for the next day with "next morning", even for an early Meetup', () => {
    expect(after('nextMorning', dec(12, 6))).toEqual(dec(13, 9));
  });

  it('rolls over the end of the year', () => {
    expect(after('3h', dec(31, 21))).toEqual(new Date(2027, 0, 1, 9));
    expect(after('nextMorning', dec(31, 19))).toEqual(new Date(2027, 0, 1, 9));
  });
});

// America/New_York: clocks go 02:00 → 03:00 on 8 March 2026 and 02:00 → 01:00 on 1 November 2026.
// Expected values are in UTC so they don't lean on the same local-time maths as the code.
describe('on a DST transition day', () => {
  const at = (iso: string) => new Date(iso);
  const now = at('2026-01-01T00:00:00Z');

  it('runs in the pinned timezone', () => {
    expect(new Date(2026, 2, 7, 12).toISOString()).toBe('2026-03-07T17:00:00.000Z');
    expect(new Date(2026, 2, 8, 12).toISOString()).toBe('2026-03-08T16:00:00.000Z');
  });

  it('counts hour offsets as real hours when clocks go forward', () => {
    // 04:00 EDT − 2 h = 01:00 EST
    expect(before('2h', at('2026-03-08T08:00:00Z'), now)).toEqual(at('2026-03-08T06:00:00Z'));
  });

  it('counts hour offsets as real hours when clocks go back', () => {
    // 03:00 EST − 2 h = 01:00 EST, the second 01:00 of the night
    expect(before('2h', at('2026-11-01T08:00:00Z'), now)).toEqual(at('2026-11-01T06:00:00Z'));
  });

  it('keeps 09:00 and 23:00 on the wall clock', () => {
    // Meetup at 20:00 EDT on 8 March: morning is 09:00 EDT, and + 3 h is exactly 23:00 EDT.
    const spring = at('2026-03-09T00:00:00Z');
    expect(before('morning', spring, now)).toEqual(at('2026-03-08T13:00:00Z'));
    expect(after('3h', spring)).toEqual(at('2026-03-09T03:00:00Z'));
    // Meetup at 20:00 EST on 1 November: morning is 09:00 EST, and + 3 h is exactly 23:00 EST.
    const autumn = at('2026-11-02T01:00:00Z');
    expect(before('morning', autumn, now)).toEqual(at('2026-11-01T14:00:00Z'));
    expect(after('3h', autumn)).toEqual(at('2026-11-02T04:00:00Z'));
  });

  it('moves an after notification in the small hours to 09:00 the same morning', () => {
    // 00:30 EST + 3 h = 04:30 EDT → 09:00 EDT
    expect(after('3h', at('2026-03-08T05:30:00Z'))).toEqual(at('2026-03-08T13:00:00Z'));
    // 00:30 EDT + 3 h = 02:30 EST → 09:00 EST
    expect(after('3h', at('2026-11-01T04:30:00Z'))).toEqual(at('2026-11-01T14:00:00Z'));
  });

  it('gives 09:00 the next morning across the change', () => {
    // 21:00 EST on 7 March → 09:00 EDT on 8 March
    expect(after('nextMorning', at('2026-03-08T02:00:00Z'))).toEqual(at('2026-03-08T13:00:00Z'));
    // 21:00 EDT on 31 October → 09:00 EST on 1 November
    expect(after('3h', at('2026-11-01T01:00:00Z'))).toEqual(at('2026-11-01T14:00:00Z'));
  });
});
