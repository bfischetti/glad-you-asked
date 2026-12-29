import { useState } from 'react';

import type { SqlDatabase } from '@/db/tx';
import { togglePicked } from '@/domain/writeAbout';

import { haptic } from './haptics';
import { useFriendSearch } from './useFriendSearch';

/** Search, add and pick several Friends, for a Meetup's "With". */
export function useFriendPicker(db: SqlDatabase, initiallyPicked: readonly string[] = []) {
  /** Friend ids in the order picked. */
  const [picked, setPicked] = useState(initiallyPicked);

  const search = useFriendSearch(db, (friendId, clear) => {
    haptic('selection');
    setPicked((prev) => togglePicked(prev, friendId));
    clear();
  });

  return {
    ...search,
    picked,
    pickedFriends: picked.flatMap((id) => search.friends?.find((f) => f.id === id) ?? []),
    unpick: (friendId: string) => setPicked((prev) => togglePicked(prev, friendId)),
  };
}
