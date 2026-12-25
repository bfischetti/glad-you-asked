import { listBriefNotes } from '@/db/brief';
import { getFriend, type FriendListItem } from '@/db/friends';
import { listImportantDates, type ImportantDate } from '@/db/importantDates';
import { listRelations, type Relation } from '@/db/relations';
import type { BriefNote } from '@/domain/brief';

import { useTickableNotes, type NotesSource } from './useTickableNotes';

interface BriefData {
  friend: FriendListItem;
  notes: BriefNote[];
  importantDates: ImportantDate[];
  relations: Relation[];
}

const source: NotesSource<BriefData> = {
  read: async (db, friendId) => {
    const friend = await getFriend(db, friendId);
    return (
      friend && {
        friend,
        notes: await listBriefNotes(db, friendId),
        importantDates: await listImportantDates(db, friendId),
        relations: await listRelations(db, friendId),
      }
    );
  },
  notes: ({ notes }) => notes,
  mapNotes: (data, change) => ({ ...data, notes: change(data.notes) }),
};

/** A Friend with everything their Brief shows. */
export const useBrief = (friendId: string) => useTickableNotes(source, friendId);
