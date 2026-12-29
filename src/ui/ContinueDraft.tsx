import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';

import { getDraft } from '@/db/drafts';

import { CaptureLoad } from './CaptureLoad';
import { CaptureMeetup } from './CaptureMeetup';
import { EditNote } from './EditNote';
import { WriteNote } from './NewNote';

/** Capture with a Draft picked on Home: always just that one Note. */
export function ContinueDraft({ draftId }: { draftId: string }) {
  const db = useSQLiteContext();
  const read = useCallback(() => getDraft(db, draftId), [db, draftId]);
  return (
    <CaptureLoad read={read}>
      {(draft) =>
        draft.noteId !== null ? (
          <EditNote noteId={draft.noteId} />
        ) : draft.meetupId !== null ? (
          <CaptureMeetup meetupId={draft.meetupId} onlyFriendId={draft.friendId} />
        ) : (
          // This one, as the same Friend can have another.
          <WriteNote friendId={draft.friendId} draft={draft} fromWriteAbout={false} />
        )
      }
    </CaptureLoad>
  );
}
