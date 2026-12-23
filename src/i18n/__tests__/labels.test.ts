import type { FormatContext } from '../format';
import { friendDetail, spokeOnLabel, notesSavedMessage } from '../labels';

const ctx: FormatContext = {
  locale: 'en-GB',
  uses24hourClock: true,
  timeZone: 'Europe/London',
  now: new Date('2026-12-23T12:00:00Z'),
};

describe('spokeOnLabel', () => {
  it('says Today and Yesterday, then a short date', () => {
    expect(spokeOnLabel('2026-12-23', '2026-12-23', ctx)).toBe('Today');
    expect(spokeOnLabel('2026-12-22', '2026-12-23', ctx)).toBe('Yesterday');
    expect(spokeOnLabel('2026-12-12', '2026-12-23', ctx)).toBe('12 Dec');
    expect(spokeOnLabel('2025-12-12', '2026-12-23', ctx)).toBe('12 Dec 2025');
  });
});

describe('friendDetail (second line of a Friend row)', () => {
  const today = '2026-12-23';

  it('says "no notes yet" for a new Friend', () => {
    expect(friendDetail({ lastInTouch: null, hasNotes: false }, today)).toBe('no notes yet');
  });

  it('says when they were last in touch', () => {
    expect(friendDetail({ lastInTouch: '2026-12-22', hasNotes: true }, today)).toBe(
      'in touch yesterday',
    );
    expect(friendDetail({ lastInTouch: '2026-12-02', hasNotes: true }, today)).toBe(
      'in touch 3 weeks ago',
    );
  });

  it('says both after a past Meetup with no Note', () => {
    expect(friendDetail({ lastInTouch: '2026-12-23', hasNotes: false }, today)).toBe(
      'in touch today · no notes yet',
    );
  });
});

describe('notesSavedMessage', () => {
  it('names the one Note, or counts the Notes of several Friends', () => {
    expect(notesSavedMessage(1, 1)).toBe('Note saved');
    expect(notesSavedMessage(2, 3)).toBe('2 notes saved');
    expect(notesSavedMessage(1, 3)).toBe('1 note saved');
  });

  it('is nothing when every Friend was skipped or left empty', () => {
    expect(notesSavedMessage(0, 1)).toBeNull();
    expect(notesSavedMessage(0, 3)).toBeNull();
  });
});
