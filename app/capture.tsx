import { useLocalSearchParams } from 'expo-router';

import { CaptureMeetup } from '@/ui/CaptureMeetup';
import type { CaptureMeetupParams, EditNoteParams, NewNoteParams } from '@/ui/captureRoute';
import { EditNote } from '@/ui/EditNote';
import { NewNote } from '@/ui/NewNote';

/** Capture (docs/design/screens/03): edits a Note, or writes new ones. */
export default function CaptureScreen() {
  const params = useLocalSearchParams<NewNoteParams | EditNoteParams | CaptureMeetupParams>();
  if ('noteId' in params) return <EditNote noteId={params.noteId} />;
  if ('meetupId' in params) return <CaptureMeetup meetupId={params.meetupId} />;
  return <NewNote friendId={params.friendId} fromWriteAbout={params.from === 'write'} />;
}
