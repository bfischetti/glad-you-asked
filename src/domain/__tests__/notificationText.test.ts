import { t } from '@/i18n';

import { afterNotification, beforeNotification } from '../notificationText';

const before = (names: string[], openFollowUps: number) =>
  beforeNotification(
    { meetupId: 'm1', names, time: '20:00', startsTomorrow: false, openFollowUps },
    t,
  ).body;
const after = (names: string[]) => afterNotification({ meetupId: 'm1', names }, t).body;

describe('beforeNotification', () => {
  it('names the Friend, the time and the Open Follow-ups', () => {
    expect(before(['Martín'], 2)).toBe('Seeing Martín at 20:00, 2 follow-ups');
  });

  it('uses the singular for one Follow-up', () => {
    expect(before(['Martín'], 1)).toBe('Seeing Martín at 20:00, 1 follow-up');
  });

  it('says so when there is nothing to follow up', () => {
    expect(before(['Martín'], 0)).toBe('Seeing Martín at 20:00 · nothing to follow up');
  });

  it('names at most two Friends, in the order added, then +N', () => {
    expect(before(['Martín', 'Lucía'], 5)).toBe('Seeing Martín and Lucía at 20:00, 5 follow-ups');
    expect(before(['Martín', 'Lucía', 'Ana'], 5)).toBe(
      'Seeing Martín, Lucía +1 at 20:00, 5 follow-ups',
    );
    expect(before(['Zoe', 'Ana', 'Ben', 'Eva'], 0)).toBe(
      'Seeing Zoe, Ana +2 at 20:00 · nothing to follow up',
    );
  });

  it('uses the time exactly as formatted by the caller', () => {
    const input = {
      meetupId: 'm1',
      names: ['Martín'],
      time: '8:00 PM',
      startsTomorrow: false,
      openFollowUps: 0,
    };
    expect(beforeNotification(input, t).body).toBe(
      'Seeing Martín at 8:00 PM · nothing to follow up',
    );
  });

  it('says "tomorrow" when the Meetup is on the day after the notification', () => {
    const input = { meetupId: 'm1', names: ['Martín'], time: '00:30', startsTomorrow: true };
    expect(beforeNotification({ ...input, openFollowUps: 2 }, t).body).toBe(
      'Seeing Martín tomorrow at 00:30, 2 follow-ups',
    );
    expect(beforeNotification({ ...input, openFollowUps: 0 }, t).body).toBe(
      'Seeing Martín tomorrow at 00:30 · nothing to follow up',
    );
  });

  it('leaves a name that looks like a placeholder alone', () => {
    expect(before(['{{time}} $&'], 1)).toBe('Seeing {{time}} $& at 20:00, 1 follow-up');
  });

  it('carries the data that routes a tap', () => {
    const input = {
      meetupId: 'm1',
      names: ['Martín'],
      time: '20:00',
      startsTomorrow: false,
      openFollowUps: 1,
    };
    expect(beforeNotification(input, t).data).toEqual({ kind: 'before', meetupId: 'm1' });
  });
});

describe('afterNotification', () => {
  it('asks about the attendees', () => {
    expect(after(['Martín'])).toBe('What do you remember about Martín?');
    expect(after(['Martín', 'Lucía'])).toBe('What do you remember about Martín and Lucía?');
    expect(after(['Martín', 'Lucía', 'Ana'])).toBe('What do you remember about Martín, Lucía +1?');
  });

  it('carries the data that routes a tap', () => {
    expect(afterNotification({ meetupId: 'm1', names: ['Martín'] }, t).data).toEqual({
      kind: 'after',
      meetupId: 'm1',
    });
  });
});

it('refuses a Meetup with no attendees', () => {
  expect(() => before([], 0)).toThrow(/attendee/);
  expect(() => after([])).toThrow(/attendee/);
});
