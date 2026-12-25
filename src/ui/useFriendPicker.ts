import { useEffect, useMemo, useRef, useState } from 'react';

import { friendUnarchived } from '@/notifications/reminders';
import { addFriend, listFriends, unarchiveFriend, type FriendListItem } from '@/db/friends';
import type { SqlDatabase } from '@/db/tx';
import { searchFriends, type FriendSearchResult } from '@/domain/friendSearch';
import { togglePicked } from '@/domain/writeAbout';
import { t } from '@/i18n';

import { haptic } from './haptics';

/** Search, add and pick Friends: the state behind "Write about…" and a Meetup's "With". */
export function useFriendPicker(db: SqlDatabase, initiallyPicked: readonly string[] = []) {
  /** Null until read. */
  const [friends, setFriends] = useState<FriendListItem[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [query, setQuery] = useState('');
  /** Friend ids in the order picked. */
  const [picked, setPicked] = useState(initiallyPicked);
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

  const toggle = (friendId: string) => {
    haptic('selection');
    setPicked((prev) => togglePicked(prev, friendId));
    setQuery('');
  };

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

  /** Adds the Friend, then hands them to `then`, which picks them unless told otherwise. */
  const add = (name: string, then: (friendId: string) => void = toggle) =>
    once(name, async () => {
      const added = await addFriend(db, name);
      setFriends((prev) => [...(prev ?? []), added]);
      then(added.id);
    });

  const unarchiveAndPick = (friend: FriendListItem) =>
    once(friend.name, async () => {
      await unarchiveFriend(db, friend.id);
      // Tried again when the app next opens.
      friendUnarchived(db, friend.id).catch(() => {});
      setFriends((prev) =>
        (prev ?? []).map((f) => (f.id === friend.id ? { ...f, archived: false } : f)),
      );
      toggle(friend.id);
    });

  const onResult = (result: FriendSearchResult<FriendListItem>) => {
    if (pendingRef.current) return;
    if (result.type === 'add') void add(result.name);
    else if (result.type === 'archived') void unarchiveAndPick(result.friend);
    else toggle(result.friend.id);
  };

  return {
    friends,
    readFailed,
    query,
    setQuery,
    trimmed: query.trim(),
    /** Matches for the query, then "Add"; empty while nothing is typed. */
    results,
    picked,
    pickedFriends: picked.flatMap((id) => friends?.find((f) => f.id === id) ?? []),
    unpick: (friendId: string) => setPicked((prev) => togglePicked(prev, friendId)),
    toggle,
    add,
    onResult,
    pending,
    isBusy: () => pendingRef.current,
    error,
  };
}
