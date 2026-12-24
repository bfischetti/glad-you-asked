import { findNamesake, searchFriends, type SearchableFriend } from '../friendSearch';

const friend = (
  name: string,
  { archived = false, lastInTouch = null }: Partial<SearchableFriend> = {},
): SearchableFriend => ({ name, archived, lastInTouch });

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

  it('puts word-start matches before the rest', () => {
    const friends = ['Mariana', 'Juana', 'Rosa Ana', 'Ana Ruiz'].map((name) => friend(name));
    expect(names(friends, 'ana')).toEqual(['Ana Ruiz', 'Rosa Ana', 'Juana', 'Mariana']);
  });

  it('orders each group by Last in touch, most recent first and never last, ties by name', () => {
    const friends = [
      friend('Omar', { lastInTouch: '2026-12-22' }),
      friend('Tamar'),
      friend('Mara'),
      friend('Marco', { lastInTouch: '2026-11-01' }),
      friend('Martín', { lastInTouch: '2026-12-01' }),
      friend('Ana Marín', { lastInTouch: '2026-12-20' }),
      friend('Márcia', { lastInTouch: '2026-11-01' }),
    ];
    expect(names(friends, 'mar')).toEqual([
      'Ana Marín',
      'Martín',
      'Márcia',
      'Marco',
      'Mara',
      'Omar',
      'Tamar',
    ]);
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
      { id: '2', name: 'Martina', archived: false, lastInTouch: null },
      { id: '1', name: 'Martín', archived: false, lastInTouch: null },
    ];
    expect(searchFriends(friends, 'mart')[0]).toEqual({ type: 'friend', friend: friends[1] });
    expect(friends.map(({ id }) => id)).toEqual(['2', '1']);
  });

  it('puts the Add option last, below every match', () => {
    expect(searchFriends([martin, lucia, friend('Omar')], 'mar')).toEqual([
      { type: 'friend', friend: martin },
      { type: 'friend', friend: friend('Omar') },
      { type: 'add', name: 'mar', another: false },
    ]);
  });

  it.each(['Martín', ' MARTIN '])('offers to add another when %j is a Friend already', (query) => {
    expect(searchFriends([martin], query)).toEqual([
      { type: 'friend', friend: martin },
      { type: 'add', name: query.trim(), another: true },
    ]);
  });

  it('offers to add with the casing and accents as typed, without extra whitespace', () => {
    expect(searchFriends([], '  José  María ')).toEqual([
      { type: 'add', name: 'José María', another: false },
    ]);
  });

  it.each(['', '   ', '\t\n'])('returns nothing for the empty query %j', (query) => {
    expect(searchFriends([martin], query)).toEqual([]);
  });

  it('leaves out Archived friends that match only in part', () => {
    const archived = friend('Martín', { archived: true });
    expect(searchFriends([archived, friend('Martina')], 'mart')).toEqual([
      { type: 'friend', friend: friend('Martina') },
      { type: 'add', name: 'mart', another: false },
    ]);
  });

  it('offers an Archived friend with exactly that name, between the matches and Add', () => {
    const archived = friend('Martín', { archived: true });
    const martina = friend('Martina');
    expect(searchFriends([archived, martina], 'martin')).toEqual([
      { type: 'friend', friend: martina },
      { type: 'archived', friend: archived },
      { type: 'add', name: 'martin', another: true },
    ]);
  });

  it('offers both when an active and an Archived friend share the name', () => {
    const archived = friend('Martin', { archived: true });
    expect(searchFriends([archived, martin], 'martin')).toEqual([
      { type: 'friend', friend: martin },
      { type: 'archived', friend: archived },
      { type: 'add', name: 'martin', another: true },
    ]);
  });
});

describe('findNamesake', () => {
  const lucia = { id: 'f-1', name: 'Lucía' };
  const martinez = { id: 'f-2', name: 'Martín' };

  it('finds another Friend with the name, whatever the accents, case and spaces', () => {
    expect(findNamesake([lucia, martinez], ' MARTIN ', 'f-1')).toBe(martinez);
  });

  it('ignores the Friend themselves, partial matches and an empty name', () => {
    expect(findNamesake([lucia, martinez], 'martin', 'f-2')).toBeUndefined();
    expect(findNamesake([lucia, martinez], 'Mart', 'f-1')).toBeUndefined();
    expect(findNamesake([lucia, { id: 'f-3', name: '' }], ' ', 'f-1')).toBeUndefined();
  });
});
