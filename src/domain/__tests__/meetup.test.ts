import { attendeeChanges, defaultMeetupStart, isUpcoming, withDate, withTime } from '../meetup';

const at = (h: number, m = 0, day = 28) => new Date(2026, 11, day, h, m);

describe('defaultMeetupStart', () => {
  it('is an hour after the next full hour', () => {
    expect(defaultMeetupStart(at(17, 20))).toEqual(at(19));
    expect(defaultMeetupStart(at(17, 0))).toEqual(at(19));
    expect(defaultMeetupStart(at(0, 5))).toEqual(at(2));
  });

  it('may be 22:00 but no later: then it is tomorrow at 19:00', () => {
    expect(defaultMeetupStart(at(20, 59))).toEqual(at(22));
    expect(defaultMeetupStart(at(21, 0))).toEqual(at(19, 0, 29));
    expect(defaultMeetupStart(at(23, 30))).toEqual(at(19, 0, 29));
  });

  it('crosses into the next year', () => {
    expect(defaultMeetupStart(new Date(2026, 11, 31, 22, 0))).toEqual(new Date(2027, 0, 1, 19));
  });
});

describe('isUpcoming', () => {
  it('is true until the start has passed', () => {
    expect(isUpcoming(at(20, 1), at(20))).toBe(true);
    expect(isUpcoming(at(20), at(20))).toBe(true);
    expect(isUpcoming(at(19, 59), at(20))).toBe(false);
  });
});

describe('withDate and withTime', () => {
  it('change one part and keep the other', () => {
    expect(withDate(at(20, 15), new Date(2027, 0, 3, 12))).toEqual(new Date(2027, 0, 3, 20, 15));
    expect(withTime(at(20, 15), new Date(2000, 0, 1, 9, 30))).toEqual(at(9, 30));
  });
});

describe('attendeeChanges', () => {
  const now = (...ids: string[]) => ids.map((friendId, position) => ({ friendId, position }));

  it('changes nothing when the attendees are the same', () => {
    expect(attendeeChanges(now('a', 'b'), ['a', 'b'])).toEqual({ add: [], remove: [], move: [] });
  });

  it('adds at the end without touching those who stay', () => {
    expect(attendeeChanges(now('a', 'b'), ['a', 'b', 'c'])).toEqual({
      add: [{ friendId: 'c', position: 2 }],
      remove: [],
      move: [],
    });
  });

  it('removes only the one who left, moving the rest up in place', () => {
    expect(attendeeChanges(now('a', 'b', 'c'), ['a', 'c'])).toEqual({
      add: [],
      remove: ['b'],
      move: [{ friendId: 'c', position: 1 }],
    });
  });

  it('moves, never removes, someone taken out and picked again', () => {
    expect(attendeeChanges(now('a', 'b'), ['b', 'a'])).toEqual({
      add: [],
      remove: [],
      move: [
        { friendId: 'b', position: 0 },
        { friendId: 'a', position: 1 },
      ],
    });
  });
});
