import { searchFriends } from '../friendSearch';
import { returnKeyAction, shortenName, togglePicked } from '../writeAbout';

const friend = (name: string, archived = false) => ({ name, archived, lastInTouch: null });

describe('returnKeyAction (Return in the search box)', () => {
  it('adds the Friend when the add row is the only row', () => {
    expect(returnKeyAction(searchFriends([friend('Martín')], 'Ana'))).toEqual({
      type: 'add',
      name: 'Ana',
    });
  });

  it('picks the only Friend whose name is exactly what was typed', () => {
    const martin = friend('Martín');
    const results = searchFriends([martin, friend('Martina')], 'martin');
    expect(returnKeyAction(results)).toEqual({ type: 'pick', friend: martin });
  });

  it('does nothing when the typed name is ambiguous', () => {
    expect(returnKeyAction(searchFriends([friend('Martina'), friend('Omar')], 'mar'))).toBeNull();
    expect(
      returnKeyAction(searchFriends([friend('Martín'), friend('Martín')], 'Martín')),
    ).toBeNull();
  });

  it('does nothing with nothing typed', () => {
    expect(returnKeyAction(searchFriends([friend('Martín')], ''))).toBeNull();
  });
});

describe('togglePicked', () => {
  it('adds at the end and removes on a second tap', () => {
    expect(togglePicked(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePicked(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });
});

describe('shortenName', () => {
  it('keeps names of up to 16 characters', () => {
    expect(shortenName('Martín')).toBe('Martín');
    expect(shortenName('A'.repeat(16))).toBe('A'.repeat(16));
  });

  it('cuts longer ones to 16 characters, "…" included', () => {
    expect(shortenName('Lucía Fernández-Oyarzábal')).toBe('Lucía Fernández…');
    expect(shortenName('Maria del Carmen Sanchez')).toBe('Maria del Carme…');
    expect(shortenName('Maria del Carme Sanchez')).toBe('Maria del Carme…');
  });
});
