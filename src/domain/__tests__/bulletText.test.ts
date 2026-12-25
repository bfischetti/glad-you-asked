import { bulletSegments, spokenBulletText } from '../bulletText';

describe('bulletSegments', () => {
  it('returns plain text as one segment', () => {
    expect(bulletSegments('Loves jazz')).toEqual([{ text: 'Loves jazz', isTag: false }]);
  });

  it('hides fixed Tags wherever they are, without leaving gaps', () => {
    expect(spokenBulletText('Ask about Rome #followup')).toBe('Ask about Rome');
    expect(spokenBulletText('#followup Ask about Rome')).toBe('Ask about Rome');
    expect(spokenBulletText('Ask #sensitive #followup about Rome')).toBe('Ask about Rome');
    expect(spokenBulletText('Mum is ill #Sensitive')).toBe('Mum is ill');
  });

  it('keeps punctuation after a hidden Tag', () => {
    expect(spokenBulletText('Call him #followup.')).toBe('Call him.');
  });

  it('marks free-form Tags so they can be tinted, as typed', () => {
    expect(bulletSegments('New job #Work and #followup lunch')).toEqual([
      { text: 'New job ', isTag: false },
      { text: '#Work', isTag: true },
      { text: ' and lunch', isTag: false },
    ]);
  });

  it('starts with a free-form Tag when the text does', () => {
    expect(bulletSegments('#call was short')).toEqual([
      { text: '#call', isTag: true },
      { text: ' was short', isTag: false },
    ]);
  });

  it('does not treat a # inside a word as a Tag', () => {
    expect(bulletSegments('Plays C#followup')).toEqual([
      { text: 'Plays C#followup', isTag: false },
    ]);
  });

  it('shows the text as typed when it is only fixed Tags, so the row is never blank', () => {
    expect(bulletSegments('#followup #sensitive')).toEqual([
      { text: '#followup #sensitive', isTag: false },
    ]);
  });
});
