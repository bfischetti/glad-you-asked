import { useEffect, useMemo, useRef, useState } from 'react';

import { friendUnarchived } from '@/notifications/reminders';
import { addFriend, listFriends, unarchiveFriend, type FriendListItem } from '@/db/friends';
import type { SqlDatabase } from '@/db/tx';
import { searchFriends, type FriendSearchResult } from '@/domain/friendSearch';
import { t } from '@/i18n';

/**
 * Search, add and unarchive Friends: the state behind "Write about…" and a Meetup's "With".
 * `onChosen` gets the Friend tapped, once they are in the notebook and not archived, and a way to
 * empty the box for the next one.
 */
export function useFriendSearch(
  db: SqlDatabase,
  onChosen: (friendId: string, clear: () => void) => void,
) {
  /** Null until read. */
  const [friends, setFriends] = useState<FriendListItem[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** A ref, not state: a second tap or Return can arrive before the re-render. */
  const pendingRef = useRef(false);

  useEffect(() => {
    listFriends(db).then(setFriends, () => {
      setFriends([]);
      setReadFailed(true);
    });
  }, [db]);

  const results = useMemo(
    () => (friends === null ? [] : searchFriends(friends, query)),
    [friends, query],
  );

  const choose = (friendId: string) => onChosen(friendId, () => setQuery(''));

  /** Runs one write at a time; taps and Returns while it's pending do nothing. */
  const once = async (name: string, write: () => Promise<void>) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      await write();
    } catch {
      setError(t('write.error.add', { name }));
    }
    pendingRef.current = false;
    setPending(false);
  };

  const add = (name: string) =>
    once(name, async () => {
      const added = await addFriend(db, name);
      setFriends((prev) => [...(prev ?? []), added]);
      choose(added.id);
    });

  const unarchive = (friend: FriendListItem) =>
    once(friend.name, async () => {
      await unarchiveFriend(db, friend.id);
      // Tried again when the app next opens.
      friendUnarchived(db, friend.id).catch(() => {});
      setFriends((prev) =>
        (prev ?? []).map((f) => (f.id === friend.id ? { ...f, archived: false } : f)),
      );
      choose(friend.id);
    });

  const onResult = (result: FriendSearchResult<FriendListItem>) => {
    if (pendingRef.current) return;
    if (result.type === 'add') void add(result.name);
    else if (result.type === 'archived') void unarchive(result.friend);
    else choose(result.friend.id);
  };

  return {
    friends,
    readFailed,
    query,
    setQuery,
    trimmed: query.trim(),
    /** Matches for the query, then "Add"; empty while nothing is typed. */
    results,
    add,
    choose,
    onResult,
    pending,
    isBusy: () => pendingRef.current,
    error,
  };
}
