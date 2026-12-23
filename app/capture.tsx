import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useRef } from 'react';

import { saveStandaloneNote } from '@/db/notes';
import { notesSavedMessage } from '@/i18n/labels';
import { CaptureSequence, type CapturedNote } from '@/ui/CaptureSequence';
import type { CaptureParams } from '@/ui/captureRoute';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';

/** Capture: one Standalone note for each Friend picked in "Write about…" (docs/design/screens/03). */
export default function CaptureScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const params = useLocalSearchParams<CaptureParams>();
  const friendIds = useMemo(() => params.friendIds.split(','), [params.friendIds]);
  /** How many Notes were really saved: an empty one isn't. */
  const saved = useRef(0);

  const save = async (note: CapturedNote) => {
    try {
      const noteId = await saveStandaloneNote(db, note);
      if (noteId === null) return;
      saved.current += 1;
      haptic('success');
    } catch (error) {
      haptic('error');
      throw error;
    }
  };

  // Also after cancelling midway: the Notes saved before that stay.
  const close = useCallback(() => {
    const message = notesSavedMessage(saved.current, friendIds.length);
    if (message) showSnackbar(message);
    router.back();
  }, [friendIds.length, router, showSnackbar]);

  return (
    <CaptureSequence
      friendIds={friendIds}
      initialSpokeOn={params.spokeOn}
      saveNote={save}
      onClose={close}
    />
  );
}
