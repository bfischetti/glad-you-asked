import { useLocalSearchParams } from 'expo-router';

import { CaptureMeetup } from '@/ui/CaptureMeetup';
import type {
  CaptureMeetupParams,
  ContinueDraftParams,
  EditNoteParams,
  NewNoteParams,
} from '@/ui/captureRoute';
import { ContinueDraft } from '@/ui/ContinueDraft';
import { EditNote } from '@/ui/EditNote';
import { NewNote } from '@/ui/NewNote';

/** Capture (docs/design/screens/03): edits a Note, writes new ones, or goes on with a Draft. */
export default function CaptureScreen() {
  const params = useLocalSearchParams<
    NewNoteParams | EditNoteParams | CaptureMeetupParams | ContinueDraftParams
  >();
  if ('draftId' in params) return <ContinueDraft draftId={params.draftId} />;
  if ('noteId' in params) return <EditNote noteId={params.noteId} />;
  if ('meetupId' in params) return <CaptureMeetup meetupId={params.meetupId} />;
  return <NewNote friendId={params.friendId} fromWriteAbout={params.from === 'write'} />;
}
