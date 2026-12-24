import { useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo } from 'react';

import { saveStandaloneNote } from '@/db/notes';
import { CaptureMeetup } from '@/ui/CaptureMeetup';
import { CaptureSequence } from '@/ui/CaptureSequence';
import type { CaptureMeetupParams, CaptureParams, EditNoteParams } from '@/ui/captureRoute';
import { EditNote } from '@/ui/EditNote';
import { useCaptureRun } from '@/ui/useCaptureRun';

/** Capture (docs/design/screens/03): edits a Note, or writes new ones. */
export default function CaptureScreen() {
  const params = useLocalSearchParams<CaptureParams | EditNoteParams | CaptureMeetupParams>();
  if ('noteId' in params) return <EditNote noteId={params.noteId} />;
  if ('meetupId' in params) return <CaptureMeetup meetupId={params.meetupId} />;
  return <WriteNotes friendIds={params.friendIds} spokeOn={params.spokeOn} />;
}

/** One Standalone note for each Friend. */
function WriteNotes({ friendIds: joinedIds, spokeOn }: CaptureParams) {
  const db = useSQLiteContext();
  const friendIds = useMemo(() => joinedIds.split(','), [joinedIds]);
  const { save, close } = useCaptureRun(friendIds.length, ({ bullets, ...note }) =>
    saveStandaloneNote(db, { ...note, bullets: bullets.map(({ text }) => text) }),
  );

  return (
    <CaptureSequence
      friendIds={friendIds}
      initialSpokeOn={spokeOn}
      saveNote={save}
      onClose={close}
    />
  );
}
