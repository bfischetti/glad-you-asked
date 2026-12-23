export interface SearchableFriend {
  readonly name: string;
  readonly archived: boolean;
}

export type FriendSearchResult<T> =
  | { readonly type: 'friend'; readonly friend: T }
  /** Add a new Friend called `name`: the query as typed, without extra whitespace. */
  | { readonly type: 'add'; readonly name: string };

/**
 * Friends whose name contains the query, best match first, then the option to add a new Friend.
 * That option comes last to discourage duplicates. Archived friends never match, and an empty
 * query has no results at all.
 */
export function searchFriends<T extends SearchableFriend>(
  friends: readonly T[],
  query: string,
): FriendSearchResult<T>[] {
  const folded = fold(query);
  if (folded === '') return [];
  const matches = friends
    .filter((friend) => !friend.archived)
    .map((friend) => ({ friend, rank: matchRank(fold(friend.name), folded) }))
    .filter(({ rank }) => rank !== NO_MATCH)
    .sort((a, b) => a.rank - b.rank || a.friend.name.localeCompare(b.friend.name));
  return [
    ...matches.map(({ friend }) => ({ type: 'friend' as const, friend })),
    { type: 'add', name: collapseWhitespace(query) },
  ];
}

const NAME_START = 0;
const WORD_START = 1;
const ANYWHERE = 2;
const NO_MATCH = 3;

function matchRank(name: string, query: string): number {
  let index = name.indexOf(query);
  if (index === -1) return NO_MATCH;
  if (index === 0) return NAME_START;
  for (; index !== -1; index = name.indexOf(query, index + 1)) {
    if (!/[\p{L}\p{N}]$/u.test(name.slice(0, index))) return WORD_START;
  }
  return ANYWHERE;
}

/** Folds away the differences search ignores: accents, case and extra whitespace. */
function fold(text: string): string {
  return collapseWhitespace(text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
}

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}
