import { foldName, type FriendSearchResult, type SearchableFriend } from './friendSearch';

export type ReturnKeyAction<T> =
  { readonly type: 'pick'; readonly friend: T } | { readonly type: 'add'; readonly name: string };

/**
 * What Return does in the "Write about…" search box: add the Friend when the add row is
 * the only row; pick the Friend when exactly one (not archived) has precisely the typed
 * name; otherwise nothing, so a stray Return never picks the wrong person.
 */
export function returnKeyAction<T extends SearchableFriend>(
  results: readonly FriendSearchResult<T>[],
): ReturnKeyAction<T> | null {
  const add = results.find((r) => r.type === 'add');
  if (!add || add.type !== 'add') return null;
  const others = results.filter((r) => r.type !== 'add');
  if (others.length === 0) return { type: 'add', name: add.name };
  const exact = others.filter(
    (r) => r.type === 'friend' && foldName(r.friend.name) === foldName(add.name),
  );
  const only = exact.length === 1 ? exact[0] : undefined;
  return only && only.type === 'friend' ? { type: 'pick', friend: only.friend } : null;
}
