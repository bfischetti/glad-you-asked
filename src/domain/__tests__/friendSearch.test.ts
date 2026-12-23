import { searchFriends, type SearchableFriend } from '../friendSearch';

const friend = (name: string, archived = false): SearchableFriend => ({ name, archived });

const names = (friends: readonly SearchableFriend[], query: string) =>
  searchFriends(friends, query).flatMap((result) =>
    result.type === 'friend' ? [result.friend.name] : [],
  );

describe('searchFriends', () => {
  const martin = friend('Martín');
  const lucia = friend('Lucía');

  it.each(['martin', 'MARTIN', 'Martín', 'marti\u0301n', '  martin  ', 'art'])(
    'finds Martín with %j',
    (query) => {
      expect(names([martin, lucia], query)).toEqual(['Martín']);
    },
  );

  it('ignores accents typed in the query but missing from the name', () => {
    expect(names([friend('Martin')], 'martín')).toEqual(['Martin']);
  });

  it('collapses whitespace in the query and in names', () => {
    expect(names([friend('Ana  Ruiz')], ' ana \t ruiz ')).toEqual(['Ana  Ruiz']);
  });

  it('orders names starting with the query, then words starting with it, then the rest', () => {
    const friends = ['Mariana', 'Juana', 'Rosa Ana', 'Ana Ruiz'].map((name) => friend(name));
    expect(names(friends, 'ana')).toEqual(['Ana Ruiz', 'Rosa Ana', 'Juana', 'Mariana']);
  });

  it('counts a word after a hyphen or apostrophe', () => {
    const friends = ['Abrienda', "Sean O'Brien", 'Zoe Smith-Brien'].map((name) => friend(name));
    expect(names(friends, 'brien')).toEqual(["Sean O'Brien", 'Zoe Smith-Brien', 'Abrienda']);
  });

  it('matches a query that spans words', () => {
    const friends = [friend('Juana Ruiz'), friend('Rosa Ana Ruiz'), friend('Ana Ruiz')];
    expect(names(friends, 'ana r')).toEqual(['Ana Ruiz', 'Rosa Ana Ruiz', 'Juana Ruiz']);
  });

  it('sorts ties by name, with accented letters next to their plain ones', () => {
    const friends = ['Mazu', 'Márta', 'Maro', 'marco'].map((name) => friend(name));
    expect(names(friends, 'ma')).toEqual(['marco', 'Maro', 'Márta', 'Mazu']);
  });

  it('treats characters special to regular expressions as plain text', () => {
    expect(names([friend('Sam (work)'), martin], '(w')).toEqual(['Sam (work)']);
    expect(names([martin], '.*')).toEqual([]);
  });

  it('returns the Friend it was given and leaves the input order alone', () => {
    const friends = [
      { id: '2', name: 'Martina', archived: false },
      { id: '1', name: 'Martín', archived: false },
    ];
    expect(searchFriends(friends, 'mart')[0]).toEqual({ type: 'friend', friend: friends[1] });
    expect(friends.map(({ id }) => id)).toEqual(['2', '1']);
  });

  it('puts the Add option last, below every match', () => {
    expect(searchFriends([martin, lucia, friend('Omar')], 'mar')).toEqual([
      { type: 'friend', friend: martin },
      { type: 'friend', friend: friend('Omar') },
      { type: 'add', name: 'mar' },
    ]);
  });

  it('offers to add even when a Friend has exactly that name', () => {
    expect(searchFriends([martin], 'martin')).toEqual([
      { type: 'friend', friend: martin },
      { type: 'add', name: 'martin' },
    ]);
  });

  it('offers to add with the casing and accents as typed, without extra whitespace', () => {
    expect(searchFriends([], '  José  María ')).toEqual([{ type: 'add', name: 'José María' }]);
  });

  it.each(['', '   ', '\t\n'])('returns nothing for the empty query %j', (query) => {
    expect(searchFriends([martin], query)).toEqual([]);
  });

  it('never matches Archived friends', () => {
    expect(searchFriends([friend('Martín', true), friend('Martina')], 'mart')).toEqual([
      { type: 'friend', friend: friend('Martina') },
      { type: 'add', name: 'mart' },
    ]);
  });
});
