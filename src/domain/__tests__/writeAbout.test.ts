import { searchFriends } from '../friendSearch';
import { returnKeyAction } from '../writeAbout';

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
