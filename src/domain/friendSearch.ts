import { orderFriendsForHome, type HomeFriend } from './lastInTouch';

export type SearchableFriend = HomeFriend;

export type FriendSearchResult<T> =
  | { readonly type: 'friend'; readonly friend: T }
  /** An Archived friend with exactly the searched name, to unarchive and pick. */
  | { readonly type: 'archived'; readonly friend: T }
  /**
   * Add a new Friend called `name`: the query as typed, without extra whitespace. `another` is
   * true when a Friend, archived or not, already has that name.
   */
  | { readonly type: 'add'; readonly name: string; readonly another: boolean };

/**
 * Friends whose name contains the query: word-start matches first, then the rest, each by Last in
 * touch and then name. Below them, any Archived friend with exactly that name; Archived friends
 * match in no other way. The option to add a Friend always comes last, to discourage duplicates.
 * An empty query has no results at all.
 */
export function searchFriends<T extends SearchableFriend>(
  friends: readonly T[],
  query: string,
): FriendSearchResult<T>[] {
  const folded = fold(query);
  if (folded === '') return [];

  const wordStart: T[] = [];
  const elsewhere: T[] = [];
  for (const friend of orderFriendsForHome(friends)) {
    const name = fold(friend.name);
    if (matchesWordStart(name, folded)) wordStart.push(friend);
    else if (name.includes(folded)) elsewhere.push(friend);
  }
  const sameName = friends.filter((friend) => fold(friend.name) === folded);

  return [
    ...[...wordStart, ...elsewhere].map((friend) => ({ type: 'friend' as const, friend })),
    ...sameName
      .filter((friend) => friend.archived)
      .map((friend) => ({ type: 'archived' as const, friend })),
    { type: 'add', name: collapseWhitespace(query), another: sameName.length > 0 },
  ];
}

/** Whether the query appears right after the start of the name or a non-letter, non-digit. */
function matchesWordStart(name: string, query: string): boolean {
  for (let index = name.indexOf(query); index !== -1; index = name.indexOf(query, index + 1)) {
    if (!/[\p{L}\p{N}]$/u.test(name.slice(0, index))) return true;
  }
  return false;
}

/** Another Friend with this name, as search compares names. Allowed, but worth pointing out. */
export function findNamesake<T extends { readonly id: string; readonly name: string }>(
  friends: readonly T[],
  name: string,
  ownId: string,
): T | undefined {
  const folded = fold(name);
  if (folded === '') return undefined;
  return friends.find((friend) => friend.id !== ownId && fold(friend.name) === folded);
}

/** Folds away the differences search ignores: accents, case and extra whitespace. */
export function foldName(text: string): string {
  return collapseWhitespace(text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
}

const fold = foldName;

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}
